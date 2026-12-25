import { sqliteTable, text, integer, index, real, primaryKey, uniqueIndex } from "drizzle-orm/sqlite-core";

const ts = (name: string) => integer(name, { mode: "timestamp_ms" });

// ---------- Auth (Better Auth's core tables) ----------

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  createdAt: ts("created_at").notNull(),
  updatedAt: ts("updated_at").notNull(),
});

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: ts("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: ts("created_at").notNull(),
    updatedAt: ts("updated_at").notNull(),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    accessTokenExpiresAt: ts("access_token_expires_at"),
    refreshTokenExpiresAt: ts("refresh_token_expires_at"),
    scope: text("scope"),
    idToken: text("id_token"),
    password: text("password"),
    createdAt: ts("created_at").notNull(),
    updatedAt: ts("updated_at").notNull(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: ts("expires_at").notNull(),
    createdAt: ts("created_at"),
    updatedAt: ts("updated_at"),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

// ---------- Billing ----------

/** One row per company that has reached Stripe (D-038). No row means it hasn't started a trial. */
export const subscription = sqliteTable(
  "subscription",
  {
    orgId: text("org_id").primaryKey(),
    /** The person who entered the card. */
    paidBy: text("paid_by").notNull(),
    stripeCustomerId: text("stripe_customer_id").notNull().unique(),
    stripeSubscriptionId: text("stripe_subscription_id"),
    plan: text("plan").notNull().default("free"),
    status: text("status").notNull().default("none"),
    currentPeriodEnd: ts("current_period_end"),
    trialEnd: ts("trial_end"),
    cancelAtPeriodEnd: integer("cancel_at_period_end", { mode: "boolean" }).notNull().default(false),
    updatedAt: ts("updated_at").notNull(),
  },
  (t) => [index("subscription_customer_idx").on(t.stripeCustomerId), index("subscription_paid_by_idx").on(t.paidBy)],
);

/** A founding place kept for a company while its checkout is open (D-041). A finished checkout counts through `subscription`. */
export const foundingHold = sqliteTable("founding_hold", {
  orgId: text("org_id").primaryKey(),
  expiresAt: ts("expires_at").notNull(),
});

// ---------- Distillery (one organization = one company, many facilities) ----------
// Every row below carries org_id, and every query filters by it (tenant isolation).

const json = <T>(name: string) => text(name, { mode: "json" }).$type<T>();

/** A company: the tenant. Owns facilities, people, the ledger and the invoices. */
export const org = sqliteTable("org", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** The sample distillery made for a new user to explore. */
  sample: integer("sample", { mode: "boolean" }).notNull().default(false),
  /** Free by arrangement: the design partner and Rob's own companies (D-038). */
  comped: integer("comped", { mode: "boolean" }).notNull().default(false),
  /** The owner whose subscription pays for this company. */
  ownerId: text("owner_id").notNull(),
  invoicePrefix: text("invoice_prefix").notNull().default("INV"),
  address: text("address"),
  createdAt: ts("created_at").notNull(),
});

/** Who belongs to which company, and what they may do there. */
export const membership = sqliteTable(
  "membership",
  {
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["owner", "bookkeeper", "staff"] }).notNull(),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [index("membership_user_idx").on(t.userId), index("membership_org_idx").on(t.orgId)],
);

/** An invitation by email. Accepted the first time that address signs in. */
export const invite = sqliteTable(
  "invite",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role", { enum: ["owner", "bookkeeper", "staff"] }).notNull(),
    invitedBy: text("invited_by").notNull(),
    createdAt: ts("created_at").notNull(),
    acceptedAt: ts("accepted_at"),
  },
  (t) => [index("invite_email_idx").on(t.email), index("invite_org_idx").on(t.orgId)],
);

/** Rob's invitations to distillers: free for good, or a longer trial (D-039). */
export const adminInvite = sqliteTable(
  "admin_invite",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    comped: integer("comped", { mode: "boolean" }).notNull().default(false),
    trialDays: integer("trial_days").notNull().default(7),
    note: text("note"),
    invitedBy: text("invited_by").notNull(),
    createdAt: ts("created_at").notNull(),
    acceptedAt: ts("accepted_at"),
    orgId: text("org_id"),
  },
  (t) => [index("admin_invite_email_idx").on(t.email), index("admin_invite_org_idx").on(t.orgId)],
);

/** A distillery (a TTB distilled spirits plant), a tasting room or a warehouse. */
export const facility = sqliteTable(
  "facility",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind", { enum: ["dsp", "tasting_room", "warehouse"] }).notNull(),
    /** TTB registry number, for a DSP (for example DSP-HI-15012). */
    registry: text("registry"),
    location: text("location"),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [index("facility_org_idx").on(t.orgId)],
);

/** A fermenter, still, receiver, feints tank or proofing tank. */
export const vessel = sqliteTable(
  "vessel",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    facilityId: text("facility_id").notNull().references(() => facility.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind", { enum: ["fermenter", "still", "receiver", "feints", "proofing"] }).notNull(),
    capacityGal: real("capacity_gal"),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [index("vessel_org_idx").on(t.orgId)],
);

/** A serialized barrel. What is in it comes from the ledger. */
export const barrel = sqliteTable(
  "barrel",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    facilityId: text("facility_id").notNull().references(() => facility.id, { onDelete: "cascade" }),
    number: text("number").notNull(),
    cooperage: text("cooperage"),
    sizeGal: real("size_gal").notNull().default(53),
    charLevel: text("char_level"),
    rack: text("rack"),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [index("barrel_org_idx").on(t.orgId)],
);

/** A mash or fermentation. Readings and distillation are ledger events with its id. */
export const batch = sqliteTable(
  "batch",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    facilityId: text("facility_id").notNull().references(() => facility.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    spirit: text("spirit").notNull(),
    recipe: text("recipe"),
    vesselId: text("vessel_id"),
    gallons: real("gallons").notNull(),
    startedAt: ts("started_at").notNull(),
    createdBy: text("created_by").notNull(),
  },
  (t) => [index("batch_org_idx").on(t.orgId)],
);

/** A finished product: what gets bottled, sold and invoiced. */
export const sku = sqliteTable(
  "sku",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    name: text("name").notNull(),
    sizeMl: integer("size_ml").notNull(),
    proof: real("proof").notNull(),
    priceCents: integer("price_cents").notNull(),
    /** Bottles in a case. */
    casePack: integer("case_pack").notNull().default(6),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [index("sku_org_idx").on(t.orgId)],
);

/**
 * The ledger: an append-only record of everything that happened. Nothing is edited
 * in place; a mistake is fixed with a reversal. Balances, barrel and tank contents,
 * report lines and agent drafts are all computed from it.
 */
export const ledgerEvent = sqliteTable(
  "ledger_event",
  {
    /** Made on the device before the write: the idempotency key. */
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    facilityId: text("facility_id").notNull(),
    type: text("type").notNull(),
    happenedAt: ts("happened_at").notNull(),
    recordedAt: ts("recorded_at").notNull(),
    recordedBy: text("recorded_by").notNull(),
    actor: text("actor", { enum: ["person", "agent", "import"] }).notNull(),
    fromAccount: text("from_account"),
    toAccount: text("to_account"),
    /** A vessel or barrel id the spirit left. */
    fromHolder: text("from_holder"),
    /** A vessel or barrel id the spirit went into. */
    toHolder: text("to_holder"),
    wineGallons: real("wine_gallons").notNull().default(0),
    proof: real("proof").notNull().default(0),
    proofGallons: real("proof_gallons").notNull().default(0),
    batchId: text("batch_id"),
    skuId: text("sku_id"),
    units: integer("units").notNull().default(0),
    note: text("note"),
    data: json<Record<string, unknown>>("data"),
    reverses: text("reverses"),
    draftId: text("draft_id"),
  },
  (t) => [index("ledger_org_idx").on(t.orgId, t.happenedAt)],
);

/** Work an agent proposes. Nothing posts until a person approves it. */
export const draft = sqliteTable(
  "draft",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    facilityId: text("facility_id").notNull(),
    /** One draft per key: running the agents again never doubles a draft. */
    key: text("key").notNull(),
    agent: text("agent", { enum: ["reconciler", "capture", "warehouse", "close"] }).notNull(),
    month: text("month").notNull(),
    params: json<Record<string, unknown>>("params").notNull(),
    status: text("status", { enum: ["pending", "approved", "rejected", "superseded"] }).notNull(),
    editedBy: text("edited_by"),
    decidedBy: text("decided_by"),
    decidedAt: ts("decided_at"),
    reason: text("reason"),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [index("draft_org_idx").on(t.orgId), index("draft_key_idx").on(t.orgId, t.key)],
);

/** One TTB month for one facility. */
export const period = sqliteTable(
  "period",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    facilityId: text("facility_id").notNull(),
    month: text("month").notNull(),
    status: text("status", { enum: ["ready", "closed", "filed"] }).notNull(),
    readyAt: ts("ready_at"),
    closedAt: ts("closed_at"),
    closedBy: text("closed_by"),
    /** The filing packet: every report line with its value and event ids, kept forever. */
    packet: json<unknown>("packet"),
    filedAt: ts("filed_at"),
    confirmation: text("confirmation"),
  },
  (t) => [index("period_org_idx").on(t.orgId)],
);

/** A sale reported by the tasting room's point of sale (imported from a CSV). */
export const posSale = sqliteTable(
  "pos_sale",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    facilityId: text("facility_id").notNull(),
    soldOn: text("sold_on").notNull(),
    skuId: text("sku_id").notNull(),
    units: integer("units").notNull(),
    channel: text("channel").notNull(),
    importedAt: ts("imported_at").notNull(),
  },
  (t) => [index("pos_org_idx").on(t.orgId)],
);

/** A supplier invoice typed in or forwarded. Capture turns it into a receipt draft. */
export const supplierBill = sqliteTable(
  "supplier_bill",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    facilityId: text("facility_id").notNull(),
    supplier: text("supplier").notNull(),
    reference: text("reference"),
    billedOn: text("billed_on").notNull(),
    lines: json<{ item: string; qty: number; unit: string; unitCents: number; account?: string }[]>("lines").notNull(),
    createdBy: text("created_by").notNull(),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [index("bill_org_idx").on(t.orgId)],
);

/** A spreadsheet uploaded for a move from another system (D-043). The rows stay as they were in the file. */
export const importFile = sqliteTable(
  "import_file",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    facilityId: text("facility_id").notNull(),
    purpose: text("purpose", { enum: ["replay", "opening"] }).notNull(),
    month: text("month").notNull(),
    name: text("name").notNull(),
    kind: text("kind", { enum: ["barrels", "stock", "transactions"] }).notNull(),
    table: json<{ headers: string[]; rows: string[][] }>("rows").notNull(),
    rowCount: integer("row_count").notNull(),
    mapping: json<Record<string, number>>("mapping").notNull(),
    types: json<Record<string, string>>("types").notNull(),
    fixes: json<Record<string, unknown>>("fixes").notNull(),
    uploadedBy: text("uploaded_by").notNull(),
    uploadedAt: ts("uploaded_at").notNull(),
    postedAt: ts("posted_at"),
    postedBy: text("posted_by"),
  },
  (t) => [index("import_file_org_idx").on(t.orgId, t.facilityId)],
);

/** One facility's move from its old system: the reports it filed last, the causes of differences, and the switch (D-043). */
export const migration = sqliteTable(
  "migration",
  {
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    facilityId: text("facility_id").notNull(),
    oldSystem: text("old_system").notNull(),
    filedMonth: text("filed_month").notNull(),
    filed: json<Record<string, number>>("filed").notNull(),
    causes: json<Record<string, string>>("causes").notNull(),
    oldReadOnlyAt: ts("old_read_only_at"),
    oldReadOnlyBy: text("old_read_only_by"),
    switchedAt: ts("switched_at"),
    switchedBy: text("switched_by"),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.facilityId] })],
);

/** Someone the company invoices: a distributor, a retailer, a restaurant. */
export const customer = sqliteTable(
  "customer",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind", { enum: ["distributor", "retailer", "restaurant", "consumer"] }).notNull(),
    email: text("email"),
    phone: text("phone"),
    address: text("address"),
    terms: integer("terms_days").notNull().default(30),
    /** The price list they buy from. Null: the products' own prices. */
    priceListId: text("price_list_id"),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [index("customer_org_idx").on(t.orgId)],
);

/** A printable invoice. Issuing it can post the taxpaid removal of its bottles. */
export const invoice = sqliteTable(
  "invoice",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    facilityId: text("facility_id").notNull(),
    number: integer("number").notNull(),
    customerId: text("customer_id").notNull(),
    issuedOn: text("issued_on").notNull(),
    dueOn: text("due_on").notNull(),
    status: text("status", { enum: ["draft", "issued", "paid", "void"] }).notNull(),
    lines: json<{ skuId: string | null; description: string; qty: number; unitCents: number }[]>("lines").notNull(),
    notes: text("notes"),
    removeTaxpaid: integer("remove_taxpaid", { mode: "boolean" }).notNull().default(true),
    createdBy: text("created_by").notNull(),
    createdAt: ts("created_at").notNull(),
    paidOn: text("paid_on"),
  },
  (t) => [index("invoice_org_idx").on(t.orgId)],
);

/** An order from a customer. Its bottles are kept by lot until it is delivered or cancelled (D-046). */
export const salesOrder = sqliteTable(
  "sales_order",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    facilityId: text("facility_id").notNull(),
    number: integer("number").notNull(),
    customerId: text("customer_id").notNull(),
    orderedOn: text("ordered_on").notNull(),
    wantedOn: text("wanted_on"),
    status: text("status", { enum: ["open", "delivered", "cancelled"] }).notNull(),
    lines: json<{ skuId: string; units: number; unitCents: number; lots: { lotId: string; units: number }[] }[]>("lines").notNull(),
    notes: text("notes"),
    createdBy: text("created_by").notNull(),
    createdAt: ts("created_at").notNull(),
    deliveredOn: text("delivered_on"),
    invoiceId: text("invoice_id"),
  },
  (t) => [index("sales_order_org_idx").on(t.orgId)],
);

/** Prices per bottle, in cents by product, for a group of customers. */
export const priceList = sqliteTable(
  "price_list",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    prices: json<Record<string, number>>("prices").notNull(),
  },
  (t) => [index("price_list_org_idx").on(t.orgId)],
);

/** What a company pays for grain, barrels, packaging and labor, from a month on (D-046). */
export const costRate = sqliteTable(
  "cost_rate",
  {
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    from: text("from_month").notNull(),
    dollars: real("dollars").notNull(),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.key, t.from] })],
);

/** API keys for the MCP server. Only the hash is kept (D-021). */
export const apiKey = sqliteTable(
  "api_key",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    prefix: text("prefix").notNull(),
    hash: text("hash").notNull().unique(),
    createdAt: ts("created_at").notNull(),
    lastUsedAt: ts("last_used_at"),
    revokedAt: ts("revoked_at"),
  },
  (t) => [index("api_key_org_idx").on(t.orgId)],
);

/** OAuth clients registered by MCP apps such as Claude and ChatGPT (D-022). */
export const oauthClient = sqliteTable("oauth_client", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  redirectUris: text("redirect_uris", { mode: "json" }).$type<string[]>().notNull(),
  createdAt: ts("created_at").notNull(),
});

/** Authorization codes, by hash. Single use, ten minutes. */
export const oauthCode = sqliteTable("oauth_code", {
  hash: text("hash").primaryKey(),
  clientId: text("client_id").notNull().references(() => oauthClient.id, { onDelete: "cascade" }),
  orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  redirectUri: text("redirect_uri").notNull(),
  challenge: text("challenge").notNull(),
  expiresAt: ts("expires_at").notNull(),
  usedAt: ts("used_at"),
});

/** Access and refresh tokens, by hash. */
export const oauthToken = sqliteTable(
  "oauth_token",
  {
    hash: text("hash").primaryKey(),
    kind: text("kind", { enum: ["access", "refresh"] }).notNull(),
    grantId: text("grant_id").notNull(),
    clientId: text("client_id").notNull().references(() => oauthClient.id, { onDelete: "cascade" }),
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    expiresAt: ts("expires_at").notNull(),
    createdAt: ts("created_at").notNull(),
    revokedAt: ts("revoked_at"),
  },
  (t) => [index("oauth_token_grant_idx").on(t.grantId), index("oauth_token_org_idx").on(t.orgId)],
);

/** A company's own AI account for Ask (D-028): one row per provider, the key sealed with AES-GCM. */
export const aiKey = sqliteTable(
  "ai_key",
  {
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    sealed: text("sealed").notNull(),
    hint: text("hint").notNull(),
    addedBy: text("added_by").notNull(),
    addedAt: ts("added_at").notNull(),
    active: integer("active", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.provider] })],
);

/** When someone finished the first-run walkthrough (D-035). No row: show it on their next visit to the app. */
export const tour = sqliteTable("tour", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  seenAt: ts("seen_at").notNull(),
});

// ---------- Square and QuickBooks connections (P-090 to P-092, P-100 to P-102) ----------

/** An account a company connected with a sign-in. Tokens are sealed with AES-GCM. */
export const connection = sqliteTable(
  "connection",
  {
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    provider: text("provider", { enum: ["square", "quickbooks"] }).notNull(),
    /** sandbox or production. */
    env: text("env").notNull(),
    /** Square's merchant id or Intuit's company (realm) id. */
    externalId: text("external_id").notNull(),
    sealedAccess: text("sealed_access").notNull(),
    sealedRefresh: text("sealed_refresh").notNull(),
    expiresAt: ts("expires_at").notNull(),
    refreshExpiresAt: ts("refresh_expires_at"),
    broken: text("broken"),
    connectedBy: text("connected_by").notNull(),
    connectedAt: ts("connected_at").notNull(),
    checkedAt: ts("checked_at"),
    version: integer("version").notNull().default(1),
    claim: text("claim"),
    claimUntil: ts("claim_until"),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.provider] }), uniqueIndex("connection_external_idx").on(t.provider, t.env, t.externalId)],
);

/** A Square or QuickBooks sign-in someone started. Single use, ten minutes. */
export const connectState = sqliteTable(
  "connect_state",
  {
    hash: text("hash").primaryKey(),
    provider: text("provider", { enum: ["square", "quickbooks"] }).notNull(),
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    expiresAt: ts("expires_at").notNull(),
    usedBy: text("used_by"),
  },
  (t) => [index("connect_state_org_idx").on(t.orgId), index("connect_state_expires_idx").on(t.expiresAt)],
);

/** How a company's Square account maps to Proofline: its locations and what a sale takes stock from. */
export const squareSetup = sqliteTable(
  "square_setup",
  {
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    merchantId: text("merchant_id").notNull(),
    locations: json<{ id: string; name: string; timezone: string; active: boolean; facilityId: string | null }[]>("locations").notNull(),
    /** shelf: sales come off tasting-room stock. bond: sales go to the Reconciler. */
    mode: text("mode", { enum: ["shelf", "bond"] }),
    startsOn: text("starts_on"),
    confirmedAt: ts("confirmed_at"),
    confirmedBy: text("confirmed_by"),
    itemsReadAt: ts("items_read_at").notNull(),
    pulledTo: ts("pulled_to"),
    deepPulledTo: ts("deep_pulled_to"),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.merchantId] })],
);

/** One sellable thing on Square and what it takes out of stock. */
export const squareItem = sqliteTable(
  "square_item",
  {
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    merchantId: text("merchant_id").notNull(),
    variationId: text("variation_id").notNull(),
    name: text("name").notNull(),
    variation: text("variation").notNull(),
    sku: text("sku"),
    priceCents: integer("price_cents"),
    /** Null until the owner decides. */
    target: json<{ kind: "bottle"; skuId: string } | { kind: "pour"; skuId: string; ml: number } | { kind: "ignore" }>("target"),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.merchantId, t.variationId] })],
);

/** A Square order as last seen. Its stock rows are rewritten from it, so a repeat never counts twice. */
export const squareOrder = sqliteTable(
  "square_order",
  {
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    orderId: text("order_id").notNull(),
    version: integer("version").notNull(),
    state: text("state").notNull(),
    facilityId: text("facility_id").notNull(),
    mode: text("mode", { enum: ["shelf", "bond"] }).notNull(),
    soldOn: text("sold_on").notNull(),
    bookedOn: text("booked_on").notNull(),
    lines: json<{ uid: string; kind: "sale" | "return"; variationId: string | null; name: string; qty: number; target: { kind: "bottle"; skuId: string } | { kind: "pour"; skuId: string; ml: number } | { kind: "ignore" } | null }[]>("lines").notNull(),
    /** Lines with no match yet. */
    waiting: integer("waiting").notNull().default(0),
    claim: text("claim").notNull(),
    seenAt: ts("seen_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.orderId] }), index("square_order_waiting_idx").on(t.orgId, t.waiting)],
);

/**
 * Tasting-room stock leaving the shelf: sales, pours, refunds and counts. Spirit here has its
 * tax paid already, so these rows are apart from the ledger and never reach a TTB report.
 * Bottles coming in are the taxpaid moves on the ledger.
 */
export const shelfMove = sqliteTable(
  "shelf_move",
  {
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    id: text("id").notNull(),
    facilityId: text("facility_id").notNull(),
    skuId: text("sku_id").notNull(),
    kind: text("kind", { enum: ["sale", "refund", "pour", "bond_pour", "opened", "count"] }).notNull(),
    units: integer("units").notNull().default(0),
    ml: real("ml").notNull().default(0),
    happenedOn: text("happened_on").notNull(),
    orderId: text("order_id"),
    note: text("note"),
    recordedBy: text("recorded_by").notNull(),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.id] }), index("shelf_move_sku_idx").on(t.orgId, t.facilityId, t.skuId), index("shelf_move_order_idx").on(t.orgId, t.orderId)],
);

/** A QuickBooks company's chart of accounts as last read, and the mapping the back office confirmed. */
export const qboSetup = sqliteTable(
  "qbo_setup",
  {
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    realmId: text("realm_id").notNull(),
    chart: json<{ id: string; name: string; type: string; subType: string | null }[]>("chart").notNull(),
    /** Whether that company lets apps set invoice numbers. */
    customNumbers: integer("custom_numbers", { mode: "boolean" }).notNull().default(false),
    readAt: ts("read_at").notNull(),
    mapping: json<Record<string, string>>("mapping"),
    startsOn: text("starts_on"),
    confirmedBy: text("confirmed_by"),
    confirmedAt: ts("confirmed_at"),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.realmId] })],
);

/** What a Proofline entry became in QuickBooks, and how the last try went. */
export const qboLink = sqliteTable(
  "qbo_link",
  {
    orgId: text("org_id").notNull().references(() => org.id, { onDelete: "cascade" }),
    realmId: text("realm_id").notNull(),
    kind: text("kind", { enum: ["invoice", "bill", "cogs", "excise", "customer", "vendor", "item"] }).notNull(),
    localId: text("local_id").notNull(),
    qboId: text("qbo_id"),
    syncToken: text("sync_token"),
    /** What QuickBooks holds now, to tell when Proofline's side has changed. */
    fingerprint: text("fingerprint"),
    /** Intuit's requestid for the try in hand. Kept until QuickBooks gives a definite answer. */
    requestId: text("request_id"),
    attempts: integer("attempts").notNull().default(0),
    nextTryAt: ts("next_try_at"),
    failed: integer("failed", { mode: "boolean" }).notNull().default(false),
    code: text("code"),
    detail: text("detail"),
    syncedAt: ts("synced_at"),
    claim: text("claim"),
    claimUntil: ts("claim_until"),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.realmId, t.kind, t.localId] })],
);
// ---------- end of Square and QuickBooks connections ----------
