// Schema additions for the club's own Supabase project.
//
// The platform-generated `@/integrations/supabase/types` still describes the
// old Lovable Cloud instance, so it is missing the tables and functions that
// exist in the club's database (inventory, refunds, admin audit trails, AI
// sync). This module merges those real definitions into the generated type so
// the app's own clients are typed against the database they actually talk to.
//
// Column shapes below were read from the live project's PostgREST schema.
import type { Database } from "@/integrations/supabase/types";

type NoRelationships = [];

type Table<Row, Insert, Update> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: NoRelationships;
};

type InventoryItemRow = {
  id: string;
  sku: string | null;
  name: string;
  category: string;
  description: string;
  unit: string;
  quantity: number;
  minimum_quantity: number;
  location: string;
  condition_status: string;
  unit_cost: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type InventoryMovementRow = {
  id: string;
  item_id: string;
  movement_type: string;
  quantity_change: number;
  previous_quantity: number;
  new_quantity: number;
  reason: string;
  reference: string | null;
  actor_id: string;
  created_at: string;
};

type RefundRequestRow = {
  id: string;
  booking_id: string;
  request_id: string | null;
  user_id: string;
  amount: number;
  payment_method: string;
  status: string;
  reason: string | null;
  admin_note: string | null;
  external_reference: string | null;
  reviewed_by: string | null;
  processed_by: string | null;
  completed_by: string | null;
  requested_at: string;
  reviewed_at: string | null;
  processed_at: string | null;
  completed_at: string | null;
  updated_at: string;
};

type RefundActionRow = {
  id: string;
  refund_id: string;
  actor_id: string;
  action: string;
  reason: string | null;
  external_reference: string | null;
  created_at: string;
};

type BookingActionRow = {
  id: string;
  booking_id: string;
  request_id: string | null;
  actor_id: string;
  action: string;
  reason: string | null;
  created_at: string;
};

type AiSyncSettingsRow = {
  id: string;
  jalur_1_active: boolean;
  jalur_2_active: boolean;
  jalur_3_active: boolean;
  anti_loop_active: boolean;
  send_delay_seconds: number;
  bot_wa_number: string;
  trigger_keyword: string;
  waha_api_url: string;
  wa_group_id: string;
  instagram_page_id: string;
  updated_at: string;
};

type AiSyncLogRow = {
  id: string;
  channel_flow: string;
  description: string;
  payload_json: Record<string, unknown>;
  status: string;
  created_at: string;
};

type AiAgentProfileRow = {
  id: string;
  agent_key: string;
  name: string;
  model: string;
  system_prompt: string;
  welcome_message: string;
  is_active: boolean;
  temperature: number;
  max_output_tokens: number;
  updated_at: string;
  updated_by: string | null;
};

type AiIntegrationStatusRow = {
  id: string;
  provider: string;
  display_name: string;
  configured: boolean;
  endpoint_url: string | null;
  external_account_id: string | null;
  last_checked_at: string | null;
  last_error: string | null;
  updated_at: string;
};

// These additions mirror the saved finance, asset and loan migrations.
type FinanceExpenseRow = {
  id: string; expense_date: string; category: string; description: string;
  amount: number; vendor: string; payment_method: string; reference: string;
  notes: string; created_by: string | null; created_at: string; updated_at: string;
};
type FixedAssetRow = {
  id: string; asset_code: string; name: string; category: string; description: string;
  serial_number: string | null; purchase_date: string; purchase_cost: number;
  salvage_value: number; useful_life_months: number; depreciation_method: string;
  warranty_expires_at: string | null; location: string; condition_status: string;
  status: string; inventory_item_id: string | null; supplier_id: string | null;
  notes: string; created_by: string | null; created_at: string; updated_at: string;
  disposal_date: string | null; disposal_method: string | null; disposal_value: number;
  disposal_reason: string; disposed_by: string | null;
};
type MaintenanceRow = {
  id: string; asset_id: string; maintenance_date: string; maintenance_type: string;
  description: string; cost: number; performed_by: string;
  next_maintenance_date: string | null; created_by: string | null; created_at: string;
};
type PurchaseRow = {
  id: string; purchase_code: string; supplier_id: string | null; purchased_at: string;
  total_amount: number; notes: string; actor_id: string; created_at: string;
};
type SupplierRow = {
  id: string; name: string; contact_person: string; phone: string; email: string;
  address: string; notes: string; is_active: boolean; created_at: string; updated_at: string;
};
type PurchaseItemRow = {
  id: string; purchase_id: string; item_id: string; quantity: number;
  unit_cost: number; line_total: number | null;
};
type LoanRow = {
  id: string; loan_code: string; borrower_name: string; borrower_type: string;
  borrower_contact: string; purpose: string; borrowed_at: string; due_at: string | null;
  status: string; notes: string; actor_id: string; created_at: string; updated_at: string;
};
type LoanItemRow = {
  id: string; loan_id: string; item_id: string; quantity_borrowed: number;
  quantity_returned: number; condition_on_return: string | null;
  return_notes: string; created_at: string;
};
type OrderPaymentRow = {
  paid_at: string | null; paid_method: string | null;
  payment_reference: string; paid_by: string | null;
};
type WithDefaults<Row, Required extends keyof Row> = Partial<Row> & Pick<Row, Required>;
type ForeignKey<Name extends string, Column extends string, Target extends string> = {
  foreignKeyName: Name;
  columns: [Column];
  isOneToOne: false;
  referencedRelation: Target;
  referencedColumns: ["id"];
};


type EventAttendanceRow = {
  id: string; event_id: string; booking_id: string; status: string;
  checked_in_at: string | null; checked_in_by: string | null; note: string;
  created_at: string; updated_at: string;
};
type EventMatchPlanRow = { id: string; event_id: string; title: string; created_by: string | null; created_at: string };
type EventMatchRow = {
  score_a: number | null; score_b: number | null;
  id: string; plan_id: string; event_id: string; match_no: number; court: string;
  scheduled_at: string | null; status: string; notes: string; created_at: string;
};
type EventMatchPlayerRow = {
  id: string; match_id: string; event_id: string; booking_id: string;
  team: string; position: number; created_at: string;
};

type BookingPaymentFields = {
  payment_provider: "gopay_manual" | "xendit" | null;
  payment_proof_path: string | null;
  payment_proof_uploaded_at: string | null;
  waitlist_offered_at: string | null;
  waitlist_offer_expires_at: string | null;
};

type BaseBookingTable = Database["public"]["Tables"]["bookings"];

export type GoPayExceptionRow = {
  id: string; booking_id: string; user_id: string; transaction_id: string; gross_idr: number;
  merchant_time: string; category: "late_or_cancelled" | "duplicate" | "amount_mismatch";
  status: "pending_review" | "processing" | "refunded";
  matching_note: string; recorded_by: string; recorded_at: string; updated_at: string;
  refund_reference: string | null; refund_note: string | null; refunded_at: string | null; refunded_by: string | null;
};
type NewtonTables = {
  newton_xendit_callback_reviews: Table<{id:string;booking_id:string;received_amount:number;reason:string;received_at:string}, never, never>;
  newton_schedule_signal: Table<{id:boolean;revision:string}, never, never>;
  newton_bridge_signals: Table<{id:string;device_id:string;event_key:string;gross_idr:number;notice_at:string;received_at:string},never,never>;
  newton_gopay_receipts: Table<{booking_id:string;transaction_id:string;gross_idr:number;merchant_time:string;reviewed_by:string;reviewed_at:string}, never, never>;
  newton_gopay_exceptions: Table<GoPayExceptionRow, never, never>;
  // Live club database fields; retain generated booking foreign keys.
  bookings: {
    Row: BaseBookingTable["Row"] & BookingPaymentFields;
    Insert: BaseBookingTable["Insert"] & Partial<BookingPaymentFields>;
    Update: BaseBookingTable["Update"] & Partial<BookingPaymentFields>;
    Relationships: BaseBookingTable["Relationships"];
  };
  event_attendance: Table<EventAttendanceRow, WithDefaults<EventAttendanceRow, "event_id" | "booking_id">, Partial<EventAttendanceRow>>;
  event_match_plans: Table<EventMatchPlanRow, WithDefaults<EventMatchPlanRow, "event_id">, Partial<EventMatchPlanRow>>;
  event_matches: Table<EventMatchRow, WithDefaults<EventMatchRow, "plan_id" | "event_id" | "match_no" | "court">, Partial<EventMatchRow>>;
  event_match_players: Table<EventMatchPlayerRow, WithDefaults<EventMatchPlayerRow, "match_id" | "event_id" | "booking_id" | "team" | "position">, Partial<EventMatchPlayerRow>>;
  finance_expenses: Table<FinanceExpenseRow, WithDefaults<FinanceExpenseRow, "category" | "description" | "amount">, Partial<FinanceExpenseRow>>;
  fixed_assets: Table<FixedAssetRow, WithDefaults<FixedAssetRow, "asset_code" | "name">, Partial<FixedAssetRow>>;
  fixed_asset_maintenance: Omit<Table<MaintenanceRow, WithDefaults<MaintenanceRow, "asset_id" | "description">, Partial<MaintenanceRow>>, "Relationships"> & {
    Relationships: [ForeignKey<"fixed_asset_maintenance_asset_id_fkey", "asset_id", "fixed_assets">];
  };
  inventory_suppliers: Table<SupplierRow, WithDefaults<SupplierRow, "name">, Partial<SupplierRow>>;
  inventory_purchases: Omit<Table<PurchaseRow, WithDefaults<PurchaseRow, "purchase_code" | "actor_id">, Partial<PurchaseRow>>, "Relationships"> & {
    Relationships: [ForeignKey<"inventory_purchases_supplier_id_fkey", "supplier_id", "inventory_suppliers">];
  };
  inventory_purchase_items: Omit<Table<PurchaseItemRow, WithDefaults<Omit<PurchaseItemRow, "line_total">, "purchase_id" | "item_id" | "quantity">, Partial<Omit<PurchaseItemRow, "line_total">>>, "Relationships"> & {
    Relationships: [
      ForeignKey<"inventory_purchase_items_purchase_id_fkey", "purchase_id", "inventory_purchases">,
      ForeignKey<"inventory_purchase_items_item_id_fkey", "item_id", "inventory_items">,
    ];
  };
  inventory_loans: Table<LoanRow, WithDefaults<LoanRow, "loan_code" | "borrower_name" | "actor_id">, Partial<LoanRow>>;
  inventory_loan_items: Omit<Table<LoanItemRow, WithDefaults<LoanItemRow, "loan_id" | "item_id" | "quantity_borrowed">, Partial<LoanItemRow>>, "Relationships"> & {
    Relationships: [
      ForeignKey<"inventory_loan_items_loan_id_fkey", "loan_id", "inventory_loans">,
      ForeignKey<"inventory_loan_items_item_id_fkey", "item_id", "inventory_items">,
    ];
  };
  orders: Table<OrderPaymentRow, Partial<OrderPaymentRow>, Partial<OrderPaymentRow>>;
  inventory_items: Table<
    InventoryItemRow,
    {
      id?: string;
      sku?: string | null;
      name: string;
      category: string;
      description?: string;
      unit?: string;
      quantity?: number;
      minimum_quantity?: number;
      location?: string;
      condition_status?: string;
      unit_cost?: number | null;
      is_active?: boolean;
      created_at?: string;
      updated_at?: string;
    },
    Partial<InventoryItemRow>
  >;
  inventory_movements: Table<
    InventoryMovementRow,
    {
      id?: string;
      item_id: string;
      movement_type: string;
      quantity_change: number;
      previous_quantity?: number;
      new_quantity?: number;
      reason?: string;
      reference?: string | null;
      actor_id?: string;
      created_at?: string;
    },
    Partial<InventoryMovementRow>
  >;
  refund_requests: Table<
    RefundRequestRow,
    {
      id?: string;
      booking_id: string;
      request_id?: string | null;
      user_id: string;
      amount: number;
      payment_method: string;
      status?: string;
      reason?: string | null;
      admin_note?: string | null;
      external_reference?: string | null;
      reviewed_by?: string | null;
      processed_by?: string | null;
      completed_by?: string | null;
      requested_at?: string;
      reviewed_at?: string | null;
      processed_at?: string | null;
      completed_at?: string | null;
      updated_at?: string;
    },
    Partial<RefundRequestRow>
  >;
  refund_admin_actions: Table<
    RefundActionRow,
    {
      id?: string;
      refund_id: string;
      actor_id?: string;
      action: string;
      reason?: string | null;
      external_reference?: string | null;
      created_at?: string;
    },
    Partial<RefundActionRow>
  >;
  booking_admin_actions: Table<
    BookingActionRow,
    {
      id?: string;
      booking_id: string;
      request_id?: string | null;
      actor_id?: string;
      action: string;
      reason?: string | null;
      created_at?: string;
    },
    Partial<BookingActionRow>
  >;
  ai_sync_settings: Table<
    AiSyncSettingsRow,
    AiSyncSettingsRow,
    Partial<AiSyncSettingsRow>
  >;
  ai_sync_logs: Table<AiSyncLogRow, AiSyncLogRow, Partial<AiSyncLogRow>>;
  ai_agent_profiles: Table<
    AiAgentProfileRow,
    AiAgentProfileRow,
    Partial<AiAgentProfileRow>
  >;
  ai_integration_status: Table<
    AiIntegrationStatusRow,
    AiIntegrationStatusRow,
    Partial<AiIntegrationStatusRow>
  >;
  // Feature-image columns that the live `events` table has but the stale
  // generated type does not.
  events: Table<
    { image_url: string | null; image_path: string | null; status: string; deleted_at: string | null },
    { image_url?: string | null; image_path?: string | null; status?: string; deleted_at?: string | null },
    { image_url?: string | null; image_path?: string | null; status?: string; deleted_at?: string | null }
  >;
};

type NewtonFunctions = {
  cancel_event: { Args: {_event_id:string;_reason:string}; Returns: unknown };
  manage_event_lifecycle: { Args: {_event_id:string;_action:string;_reason?:string}; Returns: unknown };
  admin_set_scoped_role: { Args: {_user_id:string;_scope:string;_reason:string}; Returns: string };
  admin_scoped_mabar_roster: { Args: {_event_id:string}; Returns: unknown };
  admin_scoped_mabar_schedule: { Args: {_event_id:string|null;_payload:Record<string,unknown>}; Returns: string };
  admin_scoped_mabar_attendance: { Args: {_booking_id:string;_present:boolean}; Returns: string };
  admin_scoped_mabar_match_plan: { Args: {_event_id:string;_matches:Array<{court:string;team_a:string[];team_b:string[]}>;_title:string}; Returns: string };
  admin_scoped_member_list: { Args: {_search:string;_offset:number}; Returns: unknown };
  admin_scoped_member_update: { Args: {_user_id:string;_name:string;_whatsapp:string;_level:string}; Returns: string };
  admin_scoped_finance_summary: { Args: {_from:string;_to:string}; Returns: unknown };
  admin_access_level: { Args: Record<string,never>; Returns: string };
  admin_list_role_accounts: { Args: {_offset?:number}; Returns: unknown };
  admin_lookup_role_account: { Args: {_email:string}; Returns: unknown };
  admin_set_role_account: { Args: {_user_id:string;_grant_admin:boolean;_reason:string}; Returns: string };
  admin_list_role_audit: { Args: Record<string,never>; Returns: unknown };
  admin_create_bridge_device: {Args: Record<string,never>;Returns: unknown};
  admin_list_bridge_devices: {Args: Record<string,never>;Returns: unknown};
  admin_revoke_bridge_device: {Args: {_device_id:string};Returns: boolean};
  newton_session_roster: { Args: { p_event: string }; Returns: { display_name: string; initials: string; skill: string | null; is_me: boolean }[] };
  get_newton_qris_mode: { Args: Record<string, never>; Returns: string };
  player_push: { Args: { _action: string; _token?: string }; Returns: boolean };
  my_player_activity: { Args: Record<string, never>; Returns: Record<string, unknown> };
  mobile_session_players: { Args: { p_event: string }; Returns: { initials: string; skill: string; is_me: boolean }[] };
  admin_save_event_match_plan: {
    Args: { _event_id: string; _matches: Array<{ court: string; team_a: string[]; team_b: string[] }>; _title?: string };
    Returns: string;
  };
  inventory_receive_purchase: {
    Args: {
      p_supplier_id: string | null; p_items: Array<{ item_id: string; quantity: number; unit_cost: number }>;
      p_purchased_at?: string; p_notes?: string;
    };
    Returns: PurchaseRow;
  };
  admin_record_order_payment: {
    Args: { _order_id: string; _paid_method: string; _payment_reference?: string };
    Returns: Database["public"]["Tables"]["orders"]["Row"] & OrderPaymentRow;
  };
  inventory_create_loan: {
    Args: {
      p_borrower_name: string; p_borrower_type: string; p_borrower_contact: string;
      p_purpose: string; p_due_at: string | null; p_notes: string;
      p_items: Array<{ item_id: string; quantity: number }>;
    };
    Returns: LoanRow;
  };
  inventory_return_loan_item: {
    Args: { p_loan_item_id: string; p_quantity: number; p_condition: string; p_notes?: string };
    Returns: LoanItemRow;
  };
  accept_waitlist_offer: {
    Args: { _booking_id: string; _payment_method: string };
    Returns: unknown;
  };
  admin_record_gopay_exception: { Args: { _booking_id: string; _transaction_id: string; _gross_idr: number; _merchant_time: string; _matching_note: string; _checked_success: boolean }; Returns: string };
  admin_update_gopay_exception: { Args: { _exception_id: string; _status: string; _note: string; _refund_reference?: string | null; _checked_refunded?: boolean }; Returns: string };
  admin_reject_gopay: { Args: { _booking_id: string; _reason: string; _checked_no_payment: boolean }; Returns: string };
  admin_suggest_gopay_matches: {
    Args: { _gross_idr: number; _notice_at: string; _transaction_id?: string | null };
    Returns: unknown;
  };
  admin_verify_gopay: {
    Args: { _booking_id: string; _transaction_id: string; _gross_idr: number; _merchant_time: string; _checked_success: boolean };
    Returns: string;
  };
  admin_review_booking: {
    Args: {
      _booking_id: string;
      _action: string;
      _request_id?: string | null;
      _reason?: string | null;
    };
    Returns: unknown;
  };
  admin_update_refund_status: {
    Args: {
      _refund_id: string;
      _status: string;
      _reason?: string | null;
      _external_reference?: string | null;
    };
    Returns: unknown;
  };
  inventory_adjust_stock: {
    Args: {
      p_item_id: string;
      p_movement_type: string;
      p_quantity_change: number;
      p_reason: string;
      p_reference?: string | null;
    };
    Returns: unknown;
  };
  submit_booking_transfer_proof: {
    Args: { _booking_id: string; _proof_path: string };
    Returns: unknown;
  };
};

export type NewtonDatabase = Omit<Database, "public"> & {
  public: Omit<Database["public"], "Tables" | "Functions"> & {
    Tables: Database["public"]["Tables"] & NewtonTables;
    Functions: Database["public"]["Functions"] & NewtonFunctions;
  };
};

