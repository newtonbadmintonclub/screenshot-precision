import { z } from "npm:zod@3.25.76/v4";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
//#region \0rolldown/runtime.js
var __defProp = Object.defineProperty;
var __esmMin = (fn, res, err) => () => {
	if (err) throw err[0];
	try {
		return fn && (res = fn(fn = 0)), res;
	} catch (e) {
		throw err = [e], e;
	}
};
var __exportAll = (all, no_symbols) => {
	let target = {};
	for (var name in all) __defProp(target, name, {
		get: all[name],
		enumerable: true
	});
	if (!no_symbols) __defProp(target, Symbol.toStringTag, { value: "Module" });
	return target;
};
//#endregion
//#region scripts/mobile-preview/router.js
var createFileRoute = (path) => (options) => ({
	path,
	handlers: options.server.handlers
});
//#endregion
//#region src/lib/brand.ts
var BRAND;
var init_brand = __esmMin((() => {
	BRAND = {
		name: "Newton Badminton Club Malang",
		shortName: "Newton BC",
		tagline: "Mabar No Pressure, Malang Semua Teman For Sure!",
		domain: "newtonbadmintonclub.my.id",
		est: "9.9.2026",
		waNumber: "628990496925",
		waDisplay: "+62 899-0496-925",
		waShortLink: "https://bit.ly/4teqmjV",
		instagram: {
			handle: "@newtonclub09",
			url: "https://www.instagram.com/newtonclub09"
		},
		tiktok: {
			handle: "@pb.newton.mlg",
			url: "https://www.tiktok.com/@pb.newton.mlg"
		},
		x: {
			handle: "@newtonbadminton",
			url: "https://x.com/newtonbadminton"
		},
		venue: {
			name: "Galaxy Badminton Arena",
			address: "Jl. Simpang Sulfat Selatan No.5, Kota Malang",
			mapsUrl: "https://maps.app.goo.gl/h9wgTx991t6qWHf39"
		}
	};
}));
//#endregion
//#region src/lib/newton-db.ts
function resolveNewtonDbConfig(input) {
	if (input.environment === "production") return {
		environment: "production",
		url: NEWTON_SUPABASE_URL,
		publishableKey: NEWTON_SUPABASE_PUBLISHABLE_KEY
	};
	if (input.environment !== "staging" && input.environment !== "development") throw new Error("VITE_NEWTON_ENV tidak valid");
	const key = input.publishableKey?.trim();
	let url;
	try {
		url = new URL(input.url ?? "");
	} catch {
		throw new Error("URL Supabase staging belum valid");
	}
	const liveHost = new URL(NEWTON_SUPABASE_URL).hostname;
	const localHost = [
		"localhost",
		"127.0.0.1",
		"[::1]"
	].includes(url.hostname);
	if (url.hostname === liveHost || url.hostname.endsWith(".") || url.username || url.password || url.pathname !== "/" || url.search || url.hash || url.protocol !== "https:" && !(input.environment === "development" && localHost && url.protocol === "http:") || !key || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) throw new Error("Konfigurasi database development/staging Newton BC tidak aman atau belum lengkap");
	return {
		environment: input.environment,
		url: url.origin,
		publishableKey: key
	};
}
function newtonDbConfig() {
	return resolveNewtonDbConfig({
		environment: {
			"BASE_URL": "/",
			"DEV": false,
			"MODE": "production",
			"PROD": true,
			"SSR": true,
			"VITE_NEWTON_ENV": "staging",
			"VITE_NEWTON_SUPABASE_PUBLISHABLE_KEY": "sb_publishable_PTgXDepdRM7aTN0xe9Xfcg_2w6MkUcW",
			"VITE_NEWTON_SUPABASE_URL": "https://omezqvllcreewpcguftp.supabase.co"
		}["VITE_NEWTON_ENV"] || "production",
		url: {
			"BASE_URL": "/",
			"DEV": false,
			"MODE": "production",
			"PROD": true,
			"SSR": true,
			"VITE_NEWTON_ENV": "staging",
			"VITE_NEWTON_SUPABASE_PUBLISHABLE_KEY": "sb_publishable_PTgXDepdRM7aTN0xe9Xfcg_2w6MkUcW",
			"VITE_NEWTON_SUPABASE_URL": "https://omezqvllcreewpcguftp.supabase.co"
		}["VITE_NEWTON_SUPABASE_URL"],
		publishableKey: {
			"BASE_URL": "/",
			"DEV": false,
			"MODE": "production",
			"PROD": true,
			"SSR": true,
			"VITE_NEWTON_ENV": "staging",
			"VITE_NEWTON_SUPABASE_PUBLISHABLE_KEY": "sb_publishable_PTgXDepdRM7aTN0xe9Xfcg_2w6MkUcW",
			"VITE_NEWTON_SUPABASE_URL": "https://omezqvllcreewpcguftp.supabase.co"
		}["VITE_NEWTON_SUPABASE_PUBLISHABLE_KEY"]
	});
}
/** Fetch wrapper: new sb_* keys are opaque, not bearer JWTs. */
function keyFetch(key) {
	return (input, init) => {
		const headers = new Headers(typeof Request !== "undefined" && input instanceof Request ? input.headers : void 0);
		if (init?.headers) new Headers(init.headers).forEach((v, k) => headers.set(k, v));
		if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
		headers.set("apikey", key);
		return fetch(input, {
			...init,
			headers
		});
	};
}
function isGoPaySimulation() {
	return newtonDbConfig().url === "https://omezqvllcreewpcguftp.supabase.co";
}
var NEWTON_SUPABASE_URL, NEWTON_SUPABASE_PUBLISHABLE_KEY;
var init_newton_db = __esmMin((() => {
	NEWTON_SUPABASE_URL = "https://urijsqkxagpmxxmfhwcv.supabase.co";
	NEWTON_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_OfIkpPT2lefJq5wZRsVfKg_7jYDGi9M";
}));
//#endregion
//#region src/lib/newton-api.server.ts
function bearerToken(request) {
	const header = request.headers.get("authorization") ?? "";
	const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
	return token && token.split(".").length === 3 ? token : null;
}
/** Club database client; with a token it acts as that player, so row-level security applies. */
function clubClient(token) {
	const { url, publishableKey } = newtonDbConfig();
	return createClient(url, publishableKey, {
		global: {
			fetch: keyFetch(publishableKey),
			...token ? { headers: { Authorization: `Bearer ${token}` } } : {}
		},
		auth: {
			storage: void 0,
			persistSession: false,
			autoRefreshToken: false
		}
	});
}
/** Signed-in club client for an operation that requires a player. */
function clubClientFor(request) {
	return clubClient(bearerToken(request));
}
function siteUrl(request, path) {
	return `${({
		SUPABASE_URL: "https://omezqvllcreewpcguftp.supabase.co",
		SUPABASE_PUBLISHABLE_KEY: "sb_publishable_PTgXDepdRM7aTN0xe9Xfcg_2w6MkUcW",
		NEWTON_STAGING_SUPABASE_SERVICE_ROLE_KEY: globalThis.Deno?.env.get("SUPABASE_SERVICE_ROLE_KEY")
	}["LOVABLE_SITE_URL"] ?? new URL(request.url).origin).replace(/\/+$/, "")}${path}`;
}
function adminWhatsappUrl(text) {
	return `https://wa.me/${BRAND.waNumber}?text=${encodeURIComponent(text)}`;
}
var init_newton_api_server = __esmMin((() => {
	init_brand();
	init_newton_db();
}));
//#endregion
//#region src/lib/supabase-auth-api.server.ts
var supabase_auth_api_server_exports = /* @__PURE__ */ __exportAll({ authenticateApiRequest: () => authenticateApiRequest$1 });
async function authenticateApiRequest$1(request, allowAnonymous) {
	const token = bearerToken(request);
	if (!token) return allowAnonymous ? {
		userId: null,
		getDataAccessToken: async () => null
	} : null;
	const { data, error } = await clubClient().auth.getClaims(token);
	const userId = data?.claims?.sub;
	if (error || !userId) return null;
	return {
		userId,
		getDataAccessToken: async () => token
	};
}
var init_supabase_auth_api_server = __esmMin((() => {
	init_newton_api_server();
}));
//#endregion
//#region src/lib/api-auth.server.ts
var ApiAuthError = class extends Error {};
var authSetups = /* #__PURE__ */ Object.assign({});
var apiAuthModules = /* #__PURE__ */ Object.assign({ "/src/lib/supabase-auth-api.server.ts": () => Promise.resolve().then(() => (init_supabase_auth_api_server(), supabase_auth_api_server_exports)) });
async function authenticateApiRequest(request, allowAnonymous = false) {
	const setup = authSetups["/src/integrations/auth/setup.ts"];
	const hasLovableBinding = Boolean(apiAuthModules["/src/lib/lovable-auth-api.server.ts"]);
	let path = "/src/lib/supabase-auth-api.server.ts";
	if (setup || hasLovableBinding) {
		if (setup?.AUTH_SETUP !== "lovable-auth") throw new Error("Unsupported or missing generated auth setup");
		path = "/src/lib/lovable-auth-api.server.ts";
	}
	const loadBinding = apiAuthModules[path];
	if (!loadBinding) throw new Error(`Missing ${path}. Run the project's Expo auth skill after expo-backend-api.`);
	const identity = await (await loadBinding()).authenticateApiRequest(request, allowAnonymous);
	if (!identity) throw new ApiAuthError("Sign-in required");
	return identity;
}
//#endregion
//#region src/lib/api-route.ts
var API_CONTRACT = Symbol.for("lovable.apiContract");
var ApiRouteError = class extends Error {
	status;
	constructor(status, message) {
		super(message);
		this.name = "ApiRouteError";
		this.status = status;
	}
};
function apiError(status, message) {
	return new ApiRouteError(status, message);
}
var NO_INPUT = z.undefined();
function isRetired(entry) {
	return "retired" in entry;
}
function checkPrevious({ operation, previous = [] }, older) {
	const fail = (problem) => {
		throw new Error(`${operation.name}: withPrevious ${problem}`);
	};
	if (!Number.isInteger(older.until) || older.until < 1) fail("needs until as a whole number of 1 or more");
	const newer = previous[previous.length - 1];
	if (newer && older.until >= newer.until) fail(`until ${older.until} must be below ${newer.until}, the entry before it`);
	if (isRetired(older)) return;
	if (!older.input !== !older.up) fail(`until ${older.until} needs input and up together`);
	if (!older.output !== !older.down) fail(`until ${older.until} needs output and down together`);
	if (!older.input && !older.output) fail(`until ${older.until} declares neither an input nor an output`);
}
function versioned(entry) {
	const withPrevious = (older) => {
		checkPrevious(entry, older);
		const next = {
			...entry,
			previous: [...entry.previous ?? [], older]
		};
		return isRetired(older) ? next : versioned(next);
	};
	return {
		...entry,
		withPrevious
	};
}
function define(method) {
	return (operation) => versioned({
		method,
		operation
	});
}
var apiGet = define("GET");
var apiPost = define("POST");
var apiPut = define("PUT");
var apiDelete = define("DELETE");
var ALLOWED_HEADERS = "Content-Type, Authorization, API-Version, App-Version, App-Platform, App-Env";
var MAX_BODY_BYTES = 1 << 20;
function corsHeaders$1(methods) {
	return {
		"Access-Control-Allow-Origin": "*",
		"Access-Control-Allow-Methods": methods,
		"Access-Control-Allow-Headers": ALLOWED_HEADERS
	};
}
async function readBody(request) {
	if (Number(request.headers.get("Content-Length")) > MAX_BODY_BYTES) throw apiError(413, "Request body too large");
	if (!request.body) return "";
	const reader = request.body.getReader();
	const decoder = new TextDecoder();
	let received = 0;
	let text = "";
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		received += value.byteLength;
		if (received > MAX_BODY_BYTES) {
			await reader.cancel();
			throw apiError(413, "Request body too large");
		}
		text += decoder.decode(value, { stream: true });
	}
	return text + decoder.decode();
}
async function readInput(request, method, params) {
	const fromPath = params && typeof params === "object" ? params : {};
	let fromRequest = void 0;
	if (method === "GET" || method === "DELETE") {
		const raw = new URL(request.url).searchParams.get("input");
		if (raw !== null) fromRequest = JSON.parse(raw);
	} else {
		const text = await readBody(request);
		if (text) fromRequest = JSON.parse(text);
	}
	if (Object.keys(fromPath).length === 0) return fromRequest;
	if (fromRequest !== void 0 && (typeof fromRequest !== "object" || fromRequest === null || Array.isArray(fromRequest))) throw apiError(400, "Input must be a JSON object");
	return {
		...fromRequest,
		...fromPath
	};
}
var SUPABASE_ERROR_ANSWERS = {
	PGRST116: {
		status: 404,
		message: "Not found"
	},
	"42501": {
		status: 403,
		message: "Not allowed"
	},
	"23505": {
		status: 409,
		message: "Already exists"
	}
};
function supabaseErrorAnswer(error) {
	const code = error && typeof error === "object" ? error.code : void 0;
	return typeof code === "string" ? SUPABASE_ERROR_ANSWERS[code] : void 0;
}
function isNewSupabaseApiKey(value) {
	return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}
function createSupabaseFetch(supabaseKey, getAccessToken) {
	return async (input, init) => {
		const headers = new Headers(typeof Request !== "undefined" && input instanceof Request ? input.headers : void 0);
		if (init?.headers) new Headers(init.headers).forEach((value, key) => headers.set(key, value));
		if (isNewSupabaseApiKey(supabaseKey) && headers.get("Authorization") === `Bearer ${supabaseKey}`) headers.delete("Authorization");
		const token = await getAccessToken();
		if (token) headers.set("Authorization", `Bearer ${token}`);
		headers.set("apikey", supabaseKey);
		return fetch(input, {
			...init,
			headers
		});
	};
}
function createApiDatabaseClient(getAccessToken) {
	const url = {
		SUPABASE_URL: "https://omezqvllcreewpcguftp.supabase.co",
		SUPABASE_PUBLISHABLE_KEY: "sb_publishable_PTgXDepdRM7aTN0xe9Xfcg_2w6MkUcW",
		NEWTON_STAGING_SUPABASE_SERVICE_ROLE_KEY: globalThis.Deno?.env.get("SUPABASE_SERVICE_ROLE_KEY")
	}["SUPABASE_URL"];
	const key = {
		SUPABASE_URL: "https://omezqvllcreewpcguftp.supabase.co",
		SUPABASE_PUBLISHABLE_KEY: "sb_publishable_PTgXDepdRM7aTN0xe9Xfcg_2w6MkUcW",
		NEWTON_STAGING_SUPABASE_SERVICE_ROLE_KEY: globalThis.Deno?.env.get("SUPABASE_SERVICE_ROLE_KEY")
	}["SUPABASE_PUBLISHABLE_KEY"];
	if (!url || !key) throw new Error("Missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY. Connect Supabase in Lovable Cloud.");
	return createClient(url, key, {
		global: { fetch: createSupabaseFetch(key, getAccessToken) },
		auth: {
			storage: void 0,
			persistSession: false,
			autoRefreshToken: false
		}
	});
}
function callerApiVersion(request) {
	const core = (request.headers.get("API-Version") ?? "").split(/[+-]/)[0] ?? "";
	const match = /^(\d+)(\.\d+){0,2}$/.exec(core);
	return match ? Number(match[1]) : 1;
}
function respond(entry, cors) {
	const { method, operation, previous = [] } = entry;
	const currentInput = operation.input ?? NO_INPUT;
	const retired = previous.find(isRetired);
	const older = previous.filter((schema) => !isRetired(schema));
	const inputs = [];
	older.forEach((previous, i) => inputs.push(previous.input ?? inputs[i - 1] ?? currentInput));
	return async ({ request, params }) => {
		const json = (body, status = 200) => Response.json(body, {
			status,
			headers: cors
		});
		const mismatch = (what, issues) => {
			console.error(`[api] ${operation.name}: ${what} does not match its schema`, issues);
			return json({ error: "Internal error" }, 500);
		};
		try {
			const { userId, getDataAccessToken } = await authenticateApiRequest(request, operation.public);
			const version = callerApiVersion(request);
			if (retired && version <= retired.until) return json({ error: "Update required" }, 426);
			let picked = -1;
			older.forEach((previous, i) => {
				if (version <= previous.until) picked = i;
			});
			const supabase = createApiDatabaseClient(getDataAccessToken);
			let raw;
			try {
				raw = await readInput(request, method, params);
			} catch (error) {
				if (error instanceof ApiRouteError) throw error;
				return json({ error: "Input is not valid JSON" }, 400);
			}
			const inputSchema = inputs[picked] ?? currentInput;
			if (raw === void 0 && inputSchema !== NO_INPUT) {
				if (!(inputSchema !== currentInput && inputSchema.safeParse(void 0).success)) raw = {};
			}
			const parsedInput = inputSchema.safeParse(raw);
			if (!parsedInput.success) return json({
				error: "Invalid input",
				issues: parsedInput.error.issues
			}, 400);
			let input = parsedInput.data;
			for (let i = picked; i >= 0; i--) {
				const up = older[i]?.up;
				if (!up) continue;
				const newer = (inputs[i - 1] ?? currentInput).safeParse(up(input));
				if (!newer.success) return mismatch(`input translated up from API-Version ${older[i]?.until}`, newer.error.issues);
				input = newer.data;
			}
			const result = await operation.handler({
				input,
				supabase,
				userId,
				request
			});
			const parsedOutput = operation.output.safeParse(result);
			if (!parsedOutput.success) return mismatch("output", parsedOutput.error.issues);
			let output = parsedOutput.data;
			for (let i = 0; i <= picked; i++) {
				const previous = older[i];
				if (!previous?.down) continue;
				const translated = previous.output.safeParse(previous.down(output));
				if (!translated.success) return mismatch(`output translated down to API-Version ${previous.until}`, translated.error.issues);
				output = translated.data;
			}
			return json(output ?? null);
		} catch (error) {
			if (error instanceof ApiAuthError) return json({ error: error.message }, 401);
			if (error instanceof ApiRouteError && error.status < 500) return json({ error: error.message }, error.status);
			const answer = supabaseErrorAnswer(error);
			if (answer) {
				console.warn(`[api] ${operation.name}: ${answer.message}`, error);
				return json({ error: answer.message }, answer.status);
			}
			console.error(`[api] ${operation.name} failed`, error);
			return json({ error: "Internal error" }, 500);
		}
	};
}
function apiHandlers(...entries) {
	const methods = entries.map((entry) => entry.method);
	const duplicate = methods.find((method, i) => methods.indexOf(method) !== i);
	if (duplicate) throw new Error(`apiHandlers: ${duplicate} is declared twice`);
	const cors = corsHeaders$1([...methods, "OPTIONS"].join(", "));
	const handlers = { OPTIONS: async () => new Response(null, {
		status: 204,
		headers: cors
	}) };
	for (const entry of entries) handlers[entry.method] = respond(entry, cors);
	Object.defineProperty(handlers, API_CONTRACT, {
		value: entries,
		enumerable: false
	});
	return handlers;
}
//#endregion
//#region src/routes/api/public/activity.ts
init_newton_api_server();
var activity = z.object({
	total: z.number(),
	wins: z.number(),
	losses: z.number(),
	results: z.array(z.object({
		id: z.string(),
		title: z.string(),
		number: z.number(),
		start: z.string(),
		won: z.boolean(),
		own: z.number(),
		other: z.number()
	})),
	visits: z.array(z.object({
		id: z.string(),
		title: z.string(),
		at: z.string()
	})),
	games: z.array(z.object({
		id: z.string(),
		title: z.string(),
		number: z.number(),
		court: z.string(),
		status: z.string(),
		scheduled: z.string().nullable(),
		start: z.string(),
		players: z.array(z.object({
			partner: z.boolean(),
			initials: z.string()
		})).nullable()
	}))
});
var Route$12 = createFileRoute("/api/public/activity")({ server: { handlers: apiHandlers(apiGet({
	name: "getPlayerActivity",
	output: activity,
	handler: async ({ request }) => {
		const { data, error } = await clubClientFor(request).rpc("my_player_activity", {});
		if (error) throw error;
		return activity.parse(data);
	}
})) } });
//#endregion
//#region src/lib/booking-status.ts
/** A player may ask for cancel/refund or a swap only on settled tickets. */
function canRequestChange(status) {
	return {
		cancel: [
			"confirmed",
			"pending_verification",
			"waiting_list",
			"awaiting_payment"
		].includes(status),
		swap: ["confirmed", "pending_verification"].includes(status)
	};
}
function quotaState(filled, quotaMax) {
	const pct = quotaMax > 0 ? Math.min(100, Math.round(filled / quotaMax * 100)) : 0;
	const isFull = filled >= quotaMax;
	const remaining = Math.max(0, quotaMax - filled);
	return {
		pct,
		isFull,
		remaining,
		almostFull: !isFull && remaining <= 4
	};
}
/** What a player may do with a ticket, on the website and in the phone app. */
function ticketActions(status, paymentMethod, paymentExpiresAt, now = /* @__PURE__ */ new Date(), manualQris = false) {
	const expiredHold = status === "awaiting_payment" && paymentExpiresAt !== null && new Date(paymentExpiresAt) <= now;
	const can = canRequestChange(status);
	const claim = manualQris && paymentMethod === "qris" && status === "pending_verification";
	return {
		canCancel: can.cancel && !expiredHold && !claim,
		cancelIsInstant: status === "awaiting_payment" || status === "waiting_list",
		canSwap: can.swap && !claim,
		canUploadProof: status === "pending_verification" && paymentMethod === "transfer" || manualQris && paymentMethod === "qris" && status === "awaiting_payment" && paymentExpiresAt !== null && !expiredHold
	};
}
//#endregion
//#region src/routes/api/public/bookings.$id.change.ts
init_newton_api_server();
var Route$11 = createFileRoute("/api/public/bookings/$id/change")({ server: { handlers: apiHandlers(apiPost({
	name: "requestBookingChange",
	input: z.object({
		id: z.uuid(),
		type: z.enum(["cancel", "swap"]),
		reason: z.string().trim().max(500),
		replacementName: z.string().trim().max(80).optional(),
		replacementWhatsapp: z.string().trim().max(20).optional()
	}),
	output: z.object({ status: z.string() }),
	handler: async ({ input, request, userId }) => {
		const sb = clubClientFor(request);
		const { data: booking, error: readError } = await sb.from("bookings").select("id,status,payment_method,payment_provider,payment_expires_at").eq("id", input.id).eq("user_id", userId).maybeSingle();
		if (readError) throw readError;
		if (!booking) throw apiError(404, "Pendaftaran tidak ditemukan");
		const actions = ticketActions(booking.status, booking.payment_method, booking.payment_expires_at, /* @__PURE__ */ new Date(), booking.payment_provider === "gopay_manual");
		if (input.type === "cancel") {
			if (!actions.canCancel) throw apiError(409, "Pendaftaran ini tidak bisa dibatalkan.");
			if (!actions.cancelIsInstant && input.reason.length < 3) throw apiError(400, "Tulis alasan pembatalan.");
		} else {
			if (!actions.canSwap) throw apiError(409, "Pendaftaran ini tidak bisa dioper.");
			if ((input.replacementName ?? "").length < 2) throw apiError(400, "Tulis nama player pengganti.");
			if (!/^[0-9+ -]{8,20}$/.test(input.replacementWhatsapp ?? "")) throw apiError(400, "Nomor WhatsApp pengganti belum benar.");
		}
		const { error } = await sb.rpc("request_booking_change", {
			_booking_id: input.id,
			_request_type: input.type,
			_reason: input.reason || (input.type === "cancel" ? "Dibatalkan player" : ""),
			_replacement_name: input.replacementName ?? "",
			_replacement_whatsapp: input.replacementWhatsapp ?? ""
		});
		if (error) throw apiError(409, error.message || "Pengajuan gagal dikirim");
		const { data: after, error: afterError } = await sb.from("bookings").select("status").eq("id", input.id).maybeSingle();
		if (afterError) throw afterError;
		return { status: after?.status ?? booking.status };
	}
})) } });
//#endregion
//#region src/routes/api/public/bookings.$id.proof.ts
init_newton_api_server();
var EXTENSION = {
	"image/jpeg": "jpg",
	"image/png": "png"
};
async function proofTicket(request, id, userId) {
	const sb = clubClientFor(request);
	const { data, error } = await sb.from("bookings").select("id,status,payment_method,payment_provider,payment_expires_at").eq("id", id).eq("user_id", userId).maybeSingle();
	if (error) throw error;
	if (!data) throw apiError(404, "Pendaftaran tidak ditemukan");
	if (!ticketActions(data.status, data.payment_method, data.payment_expires_at, /* @__PURE__ */ new Date(), data.payment_provider === "gopay_manual").canUploadProof) throw apiError(409, "Pendaftaran ini tidak sedang menunggu bukti pembayaran.");
	return sb;
}
var Route$10 = createFileRoute("/api/public/bookings/$id/proof")({ server: { handlers: apiHandlers(apiPost({
	name: "createProofUpload",
	input: z.object({
		id: z.uuid(),
		contentType: z.enum(["image/jpeg", "image/png"])
	}),
	output: z.object({
		path: z.string(),
		uploadUrl: z.string()
	}),
	handler: async ({ input, request, userId }) => {
		if (!userId) throw apiError(401, "Masuk dulu");
		const sb = await proofTicket(request, input.id, userId);
		const path = `${userId}/${input.id}/${crypto.randomUUID()}.${EXTENSION[input.contentType]}`;
		const { data, error } = await sb.storage.from("booking-payment-proofs").createSignedUploadUrl(path);
		if (error || !data) {
			console.error("[createProofUpload]", error?.message);
			throw apiError(409, "Bukti pembayaran belum bisa diunggah. Coba lagi sebentar.");
		}
		return {
			path,
			uploadUrl: data.signedUrl
		};
	}
}), apiPut({
	name: "submitTransferProof",
	input: z.object({
		id: z.uuid(),
		path: z.string().max(200)
	}),
	output: z.object({ uploaded: z.boolean() }),
	handler: async ({ input, request, userId }) => {
		if (!userId) throw apiError(401, "Masuk dulu");
		const { error } = await (await proofTicket(request, input.id, userId)).rpc("submit_booking_transfer_proof", {
			_booking_id: input.id,
			_proof_path: input.path
		});
		if (error) throw apiError(409, error.message || "Bukti pembayaran gagal disimpan");
		return { uploaded: true };
	}
})) } });
//#endregion
//#region src/lib/event-lifecycle.ts
function lifecycleColumnsMissing(error) {
	return typeof error === "object" && error !== null && error.code === "42703";
}
/** Rows without lifecycle columns count as active and not deleted. */
function eventIsActive(event) {
	if (!event) return false;
	return (event.status ?? "active") === "active" && (event.deleted_at ?? null) === null;
}
//#endregion
//#region src/lib/gopay-qr.ts
init_newton_db();
function resolveQrisMode(raw, url) {
	if (raw === "live" && url === "https://urijsqkxagpmxxmfhwcv.supabase.co") return "live";
	if (raw === "simulation" && url === "https://omezqvllcreewpcguftp.supabase.co") return "simulation";
	return "disabled";
}
function payableQr(mode, b, active, now = Date.now()) {
	return null;
}
//#endregion
//#region src/lib/api-schemas/club.ts
var timestamp = z.iso.datetime({ offset: true });
var ClubEvent = z.object({
	id: z.uuid(),
	title: z.string(),
	eventType: z.string(),
	startsAt: timestamp,
	timeSlots: z.string(),
	venue: z.string(),
	address: z.string(),
	mapsUrl: z.string(),
	price: z.number(),
	quotaMax: z.number(),
	filled: z.number(),
	waitlist: z.number()
});
var ClubProduct = z.object({
	id: z.uuid(),
	slug: z.string(),
	name: z.string(),
	category: z.string(),
	description: z.string(),
	price: z.number(),
	stock: z.number(),
	badge: z.string().nullable(),
	sizes: z.array(z.string())
});
var ClubBooking = z.object({
	eventId: z.uuid().nullable(),
	paymentExpiresAt: timestamp.nullable(),
	id: z.uuid(),
	code: z.string(),
	status: z.string(),
	paymentMethod: z.string().nullable(),
	paymentProvider: z.string().nullable().optional(),
	qrPayload: z.string().nullable().optional(),
	waitlistPosition: z.number().nullable(),
	amount: z.number(),
	playerName: z.string(),
	createdAt: timestamp,
	eventTitle: z.string().nullable(),
	eventStartsAt: timestamp.nullable(),
	eventTimeSlots: z.string().nullable(),
	eventVenue: z.string().nullable(),
	proofUploadedAt: timestamp.nullable(),
	canCancel: z.boolean(),
	cancelIsInstant: z.boolean(),
	canSwap: z.boolean(),
	canUploadProof: z.boolean()
});
var ClubOrder = z.object({
	id: z.uuid(),
	code: z.string(),
	productName: z.string(),
	quantity: z.number(),
	size: z.string().nullable(),
	total: z.number(),
	status: z.string(),
	createdAt: timestamp
});
var PLAYER_LEVELS = [
	"Beginner",
	"Intermediate",
	"Advance"
];
var ClubProfile = z.object({
	email: z.string().nullable(),
	fullName: z.string(),
	whatsapp: z.string(),
	level: z.string()
});
//#endregion
//#region src/routes/api/public/bookings.ts
init_newton_db();
init_newton_api_server();
var iso = (value) => value ? new Date(value).toISOString() : null;
var Route$9 = createFileRoute("/api/public/bookings")({ server: { handlers: apiHandlers(apiGet({
	name: "listMyBookings",
	output: z.object({
		bookings: z.array(ClubBooking),
		qrisMode: z.enum([
			"disabled",
			"simulation",
			"live"
		]).optional()
	}),
	handler: async ({ request, userId }) => {
		const sbMine = clubClientFor(request);
		const findBookings = (eventColumns) => sbMine.from("bookings").select(`id,event_id,code,status,payment_method,payment_provider,payment_expires_at,payment_proof_uploaded_at,waitlist_position,amount,player_name,created_at,events(${eventColumns})`).eq("user_id", userId).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(100);
		let mine = await findBookings("title,starts_at,time_slots,venue,status,deleted_at");
		if (lifecycleColumnsMissing(mine.error)) mine = await findBookings("title,starts_at,time_slots,venue");
		const { data, error } = mine;
		if (error) throw error;
		const modeResult = await sbMine.rpc("get_newton_qris_mode", {});
		const qrisMode = resolveQrisMode(modeResult.error ? null : modeResult.data, newtonDbConfig().url);
		return {
			qrisMode,
			bookings: (data ?? []).map((b) => {
				const event = Array.isArray(b.events) ? b.events[0] : b.events;
				const eventIsActive$1 = eventIsActive(event);
				const actions = ticketActions(b.status, b.payment_method, b.payment_expires_at, /* @__PURE__ */ new Date(), b.payment_provider === "gopay_manual");
				return {
					id: b.id,
					eventId: b.event_id,
					paymentExpiresAt: iso(b.payment_expires_at),
					code: b.code,
					status: b.status,
					paymentMethod: b.payment_method,
					paymentProvider: b.payment_provider,
					qrPayload: payableQr(qrisMode, b, eventIsActive$1),
					waitlistPosition: b.waitlist_position,
					amount: b.amount,
					playerName: b.player_name,
					createdAt: new Date(b.created_at).toISOString(),
					eventTitle: event?.title ?? null,
					eventStartsAt: iso(event?.starts_at),
					eventTimeSlots: event?.time_slots ?? null,
					eventVenue: event?.venue ?? null,
					proofUploadedAt: iso(b.payment_proof_uploaded_at),
					...actions,
					canCancel: eventIsActive$1 && actions.canCancel,
					cancelIsInstant: eventIsActive$1 && actions.cancelIsInstant,
					canSwap: eventIsActive$1 && actions.canSwap,
					canUploadProof: eventIsActive$1 && actions.canUploadProof
				};
			})
		};
	}
}), apiPost({
	name: "createBooking",
	input: z.object({
		eventId: z.uuid(),
		playerName: z.string().trim().min(2).max(80),
		whatsapp: z.string().trim().regex(/^[0-9+ -]{8,20}$/),
		level: z.enum(PLAYER_LEVELS),
		paymentMethod: z.enum(["qris", "transfer"]).optional()
	}),
	output: z.object({
		id: z.uuid(),
		code: z.string(),
		status: z.string(),
		waitlistPosition: z.number().nullable(),
		amount: z.number()
	}),
	handler: async ({ input, request, userId }) => {
		const sb = clubClientFor(request);
		const findEvent = (columns) => sb.from("events").select(columns).eq("id", input.eventId).maybeSingle();
		let [eventRow, quota] = await Promise.all([findEvent("id,quota_max,starts_at,status,deleted_at"), sb.rpc("event_quota")]);
		if (lifecycleColumnsMissing(eventRow.error)) eventRow = await findEvent("id,quota_max,starts_at");
		const event = {
			error: eventRow.error,
			data: eventRow.data ? {
				...eventRow.data,
				status: eventRow.data.status ?? "active",
				deleted_at: eventRow.data.deleted_at ?? null
			} : null
		};
		if (event.error) throw event.error;
		if (!event.data) throw apiError(404, "Jadwal tidak ditemukan");
		if (event.data.deleted_at !== null) throw apiError(409, "Jadwal sudah tidak tersedia");
		if (event.data.status === "cancelled") throw apiError(409, "Jadwal mabar telah dibatalkan oleh Admin");
		if (event.data.status === "archived") throw apiError(409, "Jadwal mabar telah diarsipkan");
		if (event.data.status === "completed") throw apiError(409, "Jadwal mabar telah selesai");
		if (event.data.status !== "active") throw apiError(409, "Pendaftaran jadwal tidak tersedia");
		const startsAt = new Date(event.data.starts_at).getTime();
		if (!Number.isFinite(startsAt) || startsAt <= Date.now()) throw apiError(409, "Pendaftaran jadwal sudah ditutup");
		if (quota.error) throw quota.error;
		const filled = (quota.data ?? []).find((q) => q.event_id === input.eventId)?.filled ?? 0;
		const paymentMode = await sb.rpc("get_newton_qris_mode", {});
		const qrisMode = resolveQrisMode(paymentMode.error ? null : paymentMode.data, newtonDbConfig().url);
		const requested = input.paymentMethod ?? (isGoPaySimulation() ? "qris" : "transfer");
		const paymentMethod = quotaState(filled, event.data.quota_max).isFull ? "" : requested;
		if (paymentMethod === "qris" && qrisMode === "disabled") throw apiError(409, "QRIS belum tersedia. Pilih transfer manual.");
		const { data, error } = await sb.rpc("book_event", {
			_event_id: input.eventId,
			_player_name: input.playerName,
			_whatsapp: input.whatsapp,
			_level: input.level,
			_payment_method: paymentMethod
		});
		if (error) throw apiError(409, error.message || "Pendaftaran gagal");
		const row = data;
		await sb.from("profiles").update({
			full_name: input.playerName,
			whatsapp: input.whatsapp,
			level: input.level,
			updated_at: (/* @__PURE__ */ new Date()).toISOString()
		}).eq("id", userId);
		return {
			id: row.id,
			code: row.code,
			status: row.status,
			waitlistPosition: row.waitlist_position,
			amount: row.amount
		};
	}
})) } });
//#endregion
//#region src/routes/api/public/events.ts
init_newton_api_server();
var Route$8 = createFileRoute("/api/public/events")({ server: { handlers: apiHandlers(apiPost({
	name: "listSessionPlayers",
	input: z.object({ eventId: z.uuid() }),
	output: z.object({ players: z.array(z.object({
		initials: z.string(),
		display_name: z.string().optional(),
		skill: z.string().nullable(),
		is_me: z.boolean()
	})) }),
	handler: async ({ input, request }) => {
		const sb = clubClientFor(request);
		const findEvent = (lifecycle) => {
			const q = sb.from("events").select("id").eq("id", input.eventId);
			return (lifecycle ? q.eq("status", "active").is("deleted_at", null) : q).maybeSingle();
		};
		let found = await findEvent(true);
		if (lifecycleColumnsMissing(found.error)) found = await findEvent(false);
		const { data: event, error: eventError } = found;
		if (eventError) throw eventError;
		if (!event) throw apiError(404, "Jadwal sudah tidak tersedia");
		const { data, error } = await sb.rpc("newton_session_roster", { p_event: input.eventId });
		if (error) throw error;
		return { players: data ?? [] };
	}
}), apiGet({
	name: "listEvents",
	public: true,
	output: z.object({ events: z.array(ClubEvent) }),
	handler: async () => {
		const sb = clubClient();
		const since = (/* @__PURE__ */ new Date(Date.now() - 108e5)).toISOString();
		const findEvents = (lifecycle) => {
			const q = sb.from("events").select("id,title,event_type,starts_at,time_slots,venue,address,maps_url,price,quota_max");
			return (lifecycle ? q.eq("status", "active").is("deleted_at", null) : q).gte("starts_at", since).order("starts_at", { ascending: true }).order("id", { ascending: true }).limit(60);
		};
		let [events, quota] = await Promise.all([findEvents(true), sb.rpc("event_quota")]);
		if (lifecycleColumnsMissing(events.error)) events = await findEvents(false);
		if (events.error) throw events.error;
		if (quota.error) throw quota.error;
		const byId = new Map((quota.data ?? []).map((q) => [q.event_id, q]));
		return { events: (events.data ?? []).map((e) => ({
			id: e.id,
			title: e.title,
			eventType: e.event_type,
			startsAt: new Date(e.starts_at).toISOString(),
			timeSlots: e.time_slots,
			venue: e.venue,
			address: e.address,
			mapsUrl: e.maps_url,
			price: e.price,
			quotaMax: e.quota_max,
			filled: byId.get(e.id)?.filled ?? 0,
			waitlist: byId.get(e.id)?.waitlist ?? 0
		})) };
	}
})) } });
//#endregion
//#region src/routes/api/public/inbox.ts
init_newton_api_server();
var Route$7 = createFileRoute("/api/public/inbox")({ server: { handlers: apiHandlers(apiGet({
	name: "getPlayerInbox",
	output: z.object({ items: z.array(z.object({
		id: z.string(),
		title: z.string(),
		message: z.string(),
		is_read: z.boolean(),
		created_at: z.string()
	})) }),
	handler: async ({ request, userId }) => {
		const { data, error } = await clubClientFor(request).from("notifications").select("id,title,message,is_read,created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(50);
		if (error) throw error;
		return { items: data };
	}
}), apiPut({
	name: "markPlayerMessageRead",
	input: z.object({ id: z.uuid() }),
	output: z.object({ read: z.boolean() }),
	handler: async ({ request, userId, input }) => {
		const { data, error } = await clubClientFor(request).from("notifications").update({ is_read: true }).eq("user_id", userId).eq("id", input.id).select("id").maybeSingle();
		if (error) throw error;
		if (!data) throw apiError(404, "Notifikasi tidak ditemukan.");
		return { read: true };
	}
})) } });
//#endregion
//#region src/routes/api/public/links.ts
init_newton_api_server();
var Route$6 = createFileRoute("/api/public/links")({ server: { handlers: apiHandlers(apiGet({
	name: "getAppLinks",
	public: true,
	output: z.object({
		privacyUrl: z.string(),
		termsUrl: z.string(),
		ticketsUrl: z.string(),
		storeUrl: z.string(),
		adminWhatsappUrl: z.string()
	}),
	handler: ({ request }) => ({
		privacyUrl: siteUrl(request, "/privacy-policy"),
		termsUrl: siteUrl(request, "/terms-of-service"),
		ticketsUrl: siteUrl(request, "/tiket"),
		storeUrl: siteUrl(request, "/store"),
		adminWhatsappUrl: adminWhatsappUrl("Halo Admin Newton BC Malang! Saya mau tanya soal mabar.")
	})
})) } });
//#endregion
//#region src/routes/api/public/orders.ts
init_newton_api_server();
var Route$5 = createFileRoute("/api/public/orders")({ server: { handlers: apiHandlers(apiGet({
	name: "listMyOrders",
	output: z.object({ orders: z.array(ClubOrder) }),
	handler: async ({ request, userId }) => {
		const { data, error } = await clubClientFor(request).from("orders").select("id,code,product_name,quantity,size,total,status,created_at").eq("user_id", userId).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(50);
		if (error) throw error;
		return { orders: (data ?? []).map((o) => ({
			id: o.id,
			code: o.code,
			productName: o.product_name,
			quantity: o.quantity,
			size: o.size || null,
			total: o.total,
			status: o.status,
			createdAt: new Date(o.created_at).toISOString()
		})) };
	}
}), apiPost({
	name: "placeOrder",
	input: z.object({
		productId: z.uuid(),
		quantity: z.number().int().min(1).max(20),
		size: z.string().trim().max(40).optional(),
		note: z.string().trim().max(300).optional()
	}),
	output: z.object({
		code: z.string(),
		total: z.number(),
		whatsappUrl: z.string()
	}),
	handler: async ({ input, request }) => {
		const { data, error } = await clubClientFor(request).rpc("place_order", {
			_product_id: input.productId,
			_quantity: input.quantity,
			_size: input.size ?? "",
			_note: input.note ?? ""
		});
		if (error) throw apiError(409, error.message || "Pesanan gagal dibuat");
		const row = data;
		return {
			code: row.code,
			total: row.total,
			whatsappUrl: adminWhatsappUrl(`Halo Admin, saya baru pesan ${row.code} (${row.quantity}x ${row.product_name}). Mohon infonya ya!`)
		};
	}
})) } });
//#endregion
//#region src/routes/api/public/photo.ts
init_newton_api_server();
var Route$4 = createFileRoute("/api/public/photo")({ server: { handlers: apiHandlers(apiGet({
	name: "getPlayerPhoto",
	output: z.object({ url: z.string().nullable() }),
	handler: async ({ request, userId }) => {
		const bucket = clubClientFor(request).storage.from("player-photos");
		const files = await bucket.list(userId, { search: "avatar" });
		if (files.error) throw files.error;
		if (!files.data.some((file) => file.name === "avatar")) return { url: null };
		const { data, error } = await bucket.createSignedUrl(userId + "/avatar", 600);
		if (error) throw error;
		return { url: data.signedUrl };
	}
}), apiPost({
	name: "createPlayerPhotoUpload",
	input: z.object({ contentType: z.enum(["image/jpeg", "image/png"]) }),
	output: z.object({ uploadUrl: z.string() }),
	handler: async ({ request, userId }) => {
		const { data, error } = await clubClientFor(request).storage.from("player-photos").createSignedUploadUrl(userId + "/avatar", { upsert: true });
		if (error) throw error;
		return { uploadUrl: data.signedUrl };
	}
})) } });
//#endregion
//#region src/routes/api/public/products.ts
init_newton_api_server();
var Route$3 = createFileRoute("/api/public/products")({ server: { handlers: apiHandlers(apiGet({
	name: "listProducts",
	public: true,
	output: z.object({
		products: z.array(ClubProduct),
		storeUrl: z.string()
	}),
	handler: async ({ request }) => {
		const { data, error } = await clubClient().from("products").select("id,slug,name,category,description,price,stock,badge,sizes,sort_order").order("sort_order", { ascending: true }).order("id", { ascending: true }).limit(200);
		if (error) throw error;
		return {
			storeUrl: siteUrl(request, "/store"),
			products: (data ?? []).map((p) => ({
				id: p.id,
				slug: p.slug,
				name: p.name,
				category: p.category,
				description: p.description ?? "",
				price: p.price,
				stock: p.stock,
				badge: p.badge ?? null,
				sizes: p.sizes ?? []
			}))
		};
	}
})) } });
//#endregion
//#region src/lib/newton-admin.server.ts
var newton_admin_server_exports = /* @__PURE__ */ __exportAll({ newtonAdmin: () => newtonAdmin });
function newtonAdmin() {
	const { url, environment } = newtonDbConfig();
	const keyName = environment === "production" ? "NEWTON_SUPABASE_SERVICE_ROLE_KEY" : "NEWTON_STAGING_SUPABASE_SERVICE_ROLE_KEY";
	const key = {
		SUPABASE_URL: "https://omezqvllcreewpcguftp.supabase.co",
		SUPABASE_PUBLISHABLE_KEY: "sb_publishable_PTgXDepdRM7aTN0xe9Xfcg_2w6MkUcW",
		NEWTON_STAGING_SUPABASE_SERVICE_ROLE_KEY: globalThis.Deno?.env.get("SUPABASE_SERVICE_ROLE_KEY")
	}[keyName];
	if (!key) throw new Error(`${keyName} belum diatur`);
	return createClient(url, key, {
		global: { fetch: keyFetch(key) },
		auth: {
			storage: void 0,
			persistSession: false,
			autoRefreshToken: false
		}
	});
}
var init_newton_admin_server = __esmMin((() => {
	init_newton_db();
}));
//#endregion
//#region src/routes/api/public/profile.ts
init_newton_api_server();
var Route$2 = createFileRoute("/api/public/profile")({ server: { handlers: apiHandlers(apiGet({
	name: "getMyProfile",
	output: ClubProfile,
	handler: async ({ request, userId }) => {
		const sb = clubClientFor(request);
		const [profile, user] = await Promise.all([sb.from("profiles").select("full_name,whatsapp,level").eq("id", userId).maybeSingle(), sb.auth.getUser(request.headers.get("authorization")?.slice(7))]);
		if (profile.error) throw profile.error;
		return {
			email: user.data.user?.email ?? null,
			fullName: profile.data?.full_name ?? "",
			whatsapp: profile.data?.whatsapp ?? "",
			level: profile.data?.level ?? "Beginner"
		};
	}
}), apiPut({
	name: "updateMyProfile",
	input: z.object({
		fullName: z.string().trim().min(2).max(80),
		whatsapp: z.string().trim().regex(/^([+]?[0-9]{8,15})?$/),
		level: z.enum(PLAYER_LEVELS)
	}),
	output: z.object({ saved: z.boolean() }),
	handler: async ({ request, userId, input }) => {
		const { error } = await clubClientFor(request).from("profiles").upsert({
			id: userId,
			full_name: input.fullName,
			whatsapp: input.whatsapp,
			level: input.level
		}).select("id").single();
		if (error) throw apiError(409, "Profil belum tersimpan.");
		return { saved: true };
	}
}), apiDelete({
	name: "deleteMyAccount",
	output: z.object({ deleted: z.boolean() }),
	handler: async ({ userId }) => {
		const { newtonAdmin } = await Promise.resolve().then(() => (init_newton_admin_server(), newton_admin_server_exports));
		const { error } = await newtonAdmin().auth.admin.deleteUser(userId);
		if (error) {
			console.error("[deleteMyAccount]", error.message);
			throw apiError(409, "Akun ini masih punya transaksi yang tercatat. Hubungi Admin lewat WhatsApp untuk menghapusnya.");
		}
		return { deleted: true };
	}
})) } });
//#endregion
//#region src/routes/api/public/push.ts
init_newton_api_server();
var output = z.object({ enabled: z.boolean() });
async function settings(request, action, token) {
	const { data, error } = await clubClientFor(request).rpc("player_push", {
		_action: action,
		...token ? { _token: token } : {}
	});
	if (error) throw error;
	return { enabled: data === true };
}
var Route$1 = createFileRoute("/api/public/push")({ server: { handlers: apiHandlers(apiGet({
	name: "getPushPreference",
	output,
	handler: ({ request }) => settings(request, "status")
}), apiPut({
	name: "setPushPreference",
	input: z.object({ token: z.string().regex(/^(Expo|Exponent)PushToken\[[a-zA-Z0-9_-]{10,200}\]$/).nullable() }),
	output,
	handler: ({ request, input }) => settings(request, input.token ? "enable" : "disable", input.token ?? void 0)
})) } });
//#endregion
//#region src/routes/api/public/version.ts
var API_VERSION = "1";
var FLOORS = Object.values(/* @__PURE__ */ Object.assign({}))[0] ?? {};
var NO_MINIMUM = "0.0.0";
var corsHeaders = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Methods": "GET, OPTIONS",
	"Access-Control-Allow-Headers": "Content-Type, Authorization, API-Version, App-Version, App-Platform, App-Env"
};
function parseVersion(value) {
	if (typeof value !== "string") return null;
	const core = value.split(/[+-]/)[0] ?? "";
	if (!/^\d+(\.\d+){0,2}$/.test(core)) return null;
	const parts = core.split(".").map(Number);
	while (parts.length < 3) parts.push(0);
	return parts;
}
function isOlder(version, minimum) {
	for (let i = 0; i < 3; i++) {
		const x = version[i] ?? 0;
		const y = minimum[i] ?? 0;
		if (x !== y) return x < y;
	}
	return false;
}
function higher(a, b) {
	const left = parseVersion(a);
	const right = parseVersion(b);
	if (!left) return right ? String(b) : void 0;
	if (!right) return String(a);
	return isOlder(left, right) ? String(b) : String(a);
}
function decide(request) {
	const decision = {
		allowed: true,
		updateAvailable: false,
		minimumAppVersion: NO_MINIMUM
	};
	const appVersion = parseVersion(request.headers.get("App-Version"));
	if (!appVersion) return decision;
	const platform = request.headers.get("App-Platform")?.trim().toLowerCase();
	const every = FLOORS["*"];
	const floor = platform ? FLOORS[platform] : void 0;
	const minimum = higher(every?.min, floor?.min);
	decision.minimumAppVersion = minimum ?? NO_MINIMUM;
	const parsedMinimum = parseVersion(minimum);
	if (parsedMinimum && isOlder(appVersion, parsedMinimum)) return {
		...decision,
		allowed: false
	};
	const soft = parseVersion(higher(every?.updateAvailable, floor?.updateAvailable));
	decision.updateAvailable = soft !== null && isOlder(appVersion, soft);
	return decision;
}
var Route = createFileRoute("/api/public/version")({ server: { handlers: {
	OPTIONS: async () => new Response(null, {
		status: 204,
		headers: corsHeaders
	}),
	GET: async ({ request }) => {
		const decision = decide(request);
		return decision.allowed ? Response.json({
			allowed: true,
			updateAvailable: decision.updateAvailable
		}, { headers: corsHeaders }) : Response.json({
			allowed: false,
			minimumAppVersion: decision.minimumAppVersion,
			apiVersion: API_VERSION
		}, {
			status: 426,
			headers: corsHeaders
		});
	}
} } });
//#endregion
//#region scripts/mobile-preview/entry.js
var routes = Object.values([
	Route$12,
	Route$11,
	Route$10,
	Route$9,
	Route$8,
	Route$7,
	Route$6,
	Route$5,
	Route$4,
	Route$3,
	Route$2,
	Route$1,
	Route
]);
async function handle(request) {
	const parts = new URL(request.url).pathname.replace(/^\/(functions\/v1\/)?mobile-api\//, "/").split("/");
	for (const { path, handlers } of routes) {
		const expected = path.split("/");
		const params = {};
		if (expected.length !== parts.length || !expected.every((piece, i) => {
			if (piece === "$id") {
				params.id = parts[i];
				return !!parts[i];
			}
			return piece === parts[i];
		})) continue;
		if (!Object.hasOwn(handlers, request.method)) return new Response(null, { status: 405 });
		const response = await handlers[request.method]({
			request,
			params
		});
		response.headers.set("Cache-Control", "private, no-store");
		return response;
	}
	return new Response(null, { status: 404 });
}
if (typeof Deno !== "undefined") {
	if (Deno.env.get("SUPABASE_URL") !== "https://omezqvllcreewpcguftp.supabase.co") throw Error("Wrong staging project");
	Deno.serve(handle);
}
//#endregion
export { handle };
