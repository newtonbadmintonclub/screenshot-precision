-- BLOCKED: current postgres cannot revoke PUBLIC pg_net ACL. DO NOT EXECUTE OR ADD TOKEN until managed owner remediation and negative permission checks succeed.
BEGIN;
-- ADM-03D.10.1 candidate; requires explicit production approval.
-- Set identical high-entropy token in Vault and Edge secrets first.
-- Never put plaintext credentials in this migration, SQL output, or Git.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
DO $guard$
DECLARE j record; k text; expected_count int;
BEGIN
  SELECT jobid, active, schedule, username, command INTO STRICT j
  FROM cron.job WHERE jobname='social-media-scheduler-every-minute';
  IF NOT j.active OR j.schedule <> '* * * * *' OR j.username <> 'postgres'
    OR position('social-media-scheduler' in j.command)=0
    OR position('newton_social_anon_key' in j.command)=0
  THEN RAISE EXCEPTION 'Unexpected cron configuration; stop and re-audit'; END IF;
  FOREACH k IN ARRAY ARRAY['newton_social_project_url','newton_social_anon_key','newton_social_scheduler_token'] LOOP
    SELECT count(*) INTO expected_count FROM vault.decrypted_secrets
    WHERE name=k AND decrypted_secret IS NOT NULL AND length(decrypted_secret)>0;
    IF expected_count<>1 THEN RAISE EXCEPTION 'Required Vault secret missing or duplicated: %',k; END IF;
  END LOOP;
  IF NOT EXISTS(SELECT 1 FROM vault.decrypted_secrets WHERE name='newton_social_scheduler_token'
    AND length(decrypted_secret)>=32 AND decrypted_secret ~ '^[A-Za-z0-9_-]+$')
  THEN RAISE EXCEPTION 'Invalid scheduler token format'; END IF;
END $guard$;

-- Queue and response are service internals, not client-facing data.
REVOKE ALL ON TABLE net.http_request_queue, net._http_response FROM PUBLIC, anon, authenticated;
DO $acl$
BEGIN
  IF EXISTS (
    SELECT 1 FROM (VALUES ('anon'),('authenticated')) AS r(role_name)
    CROSS JOIN (VALUES ('net.http_request_queue'),('net._http_response')) AS t(table_name)
    CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')) AS p(priv)
    WHERE has_table_privilege(r.role_name,t.table_name,p.priv)
  ) THEN RAISE EXCEPTION 'Unexpected inherited net table permission; stop'; END IF;
END $acl$;

SELECT cron.alter_job(
  job_id := (SELECT jobid FROM cron.job WHERE jobname='social-media-scheduler-every-minute'),
  command := $job$
    SELECT net.http_post(
      url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='newton_social_project_url') || '/functions/v1/social-media-scheduler',
      headers := jsonb_build_object(
        'Content-Type','application/json',
        'apikey',(SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='newton_social_anon_key'),
        'Authorization','Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='newton_social_anon_key'),
        'x-newton-scheduler-token',(SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='newton_social_scheduler_token')
      ),
      body := jsonb_build_object('source','pg_cron','requested_at',now())
    ) AS request_id;
  $job$
);

COMMIT;
