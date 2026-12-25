import { drizzle } from "drizzle-orm/d1";
import { createAuth, oauthProviders } from "./adapters/auth/auth";
import { D1AdminReader, D1CompWriter, D1InviteLookup, D1InviteWriter } from "./adapters/d1/admin";
import { D1BillingContacts, D1BillingSummary, D1FoundingSeats, D1SeatHolds, D1SubscriptionLookup, D1SubscriptionWriter } from "./adapters/d1/billing";
import { D1CodeThrottle, D1TourLog, D1TourSeen, D1Users } from "./adapters/d1/users";
import { mailer } from "./adapters/email/mailer";
import { appEnv, appName, secret } from "./adapters/env";
import { verifyStripeSignature } from "./adapters/stripe/signature";
import { R2FileWriter, R2PublicFiles } from "./adapters/r2/files";
import { StripeGateway } from "./adapters/stripe/stripe-gateway";
import * as d1 from "./adapters/d1/distillery";
import { AddSupplierBill, ApproveDraft, EditDraft, ImportPosSales, RejectDraft, RunAgents } from "./core/agents/commands";
import { D1ImportFileWriter, D1ImportFiles, D1MigrationReader, D1MigrationWriter } from "./adapters/d1/migration";
import { D1CostRateReader, D1CostRateWriter, D1MonthlyCosts, D1OrderReader, D1OrderWriter, D1PriceListWriter, D1TillSales } from "./adapters/d1/orders";
import { SetCostRates } from "./core/costs/commands";
import { AssignPriceList, CancelOrder, DeliverOrder, SaveOrder, SavePriceList } from "./core/orders/commands";
import { D1RecordsReader } from "./adapters/d1/export";
import { SpreadsheetReader } from "./adapters/system/spreadsheet";
import { zip } from "./adapters/system/zip";
import { FinishSwitch, FixImportRow, MapImport, MarkOldReadOnly, PostImport, RemoveImport, SaveFiled, StartMigration, UndoImport, UploadImport } from "./core/migration/commands";
import { CloseMonth, MarkFiled } from "./core/close/commands";
import { RecordEntry, ReverseEntry } from "./core/floor/commands";
import { PostFloorEntries } from "./core/floor/commands/post-entries";
import { AddBarrels, AddFacility, AddSku, AddVessel, MoveBarrel, RepriceSku, StartMash } from "./core/plant/commands";
import { SeedSample } from "./core/sample/commands";
import { AddCustomer, ChangeCustomer, IssueInvoice, MarkInvoicePaid, SaveInvoice, VoidInvoice } from "./core/sales/commands";
import { AcceptInvites, CreateCompany, InviteMember, RemoveMember, UpdateCompany } from "./core/tenancy/commands";
import { ConsoleLogger, RandomIds, RandomSecrets, SystemClock } from "./adapters/system/system";
import { D1KeyList, D1KeyLookup, D1KeyWriter } from "./adapters/d1/access";
import { CreateApiKey, RevokeApiKey } from "./core/access/commands";
import * as oa from "./adapters/d1/oauth";
import { ApproveClient, Disconnect, ExchangeCode, RefreshTokens, RegisterClient } from "./core/oauth/commands";
import { FREE_PLAN, PLANS } from "./billing/plans";
import { DeleteAccount, FinishTour, RemoveAvatar, RenameUser, SetAvatar } from "./core/account/commands";
import { RequestSignInCode } from "./core/auth/commands";
import { ClaudeChat } from "./adapters/ai/claude-chat";
import { OpenAiChat } from "./adapters/ai/openai-chat";
import { ProviderKeyCheck } from "./adapters/ai/key-check";
import { D1AiConnections, D1AiKeyWriter, D1AiSecrets } from "./adapters/d1/ai";
import { AesSecretBox } from "./adapters/system/secret-box";
import { type AiProvider, type AskSource, activeOf } from "./core/ai/model";
import { ChooseAi, ConnectAi, DisconnectAi } from "./core/ai/commands";
import type { ChatModel } from "./core/chat/ports";
import { AcceptAdminInvite, ChangeSize, ExtendTrial, InviteDistillery, SetComped } from "./core/admin/commands";
import { foundingOffer } from "./core/billing/model";
import { ApplyStripeEvent, ConfirmCheckout, OpenBillingPortal, StartCheckout } from "./core/billing/commands";
// ---- Square and QuickBooks connections ----
import { CheckConnections, DisconnectAccount, FinishConnect, OpenAccess, StartConnect } from "./core/connections/commands";
import type { Provider } from "./core/connections/model";
import type { SignInLink, TokenDesk } from "./core/connections/ports";
import { BookOrders, ConfirmSquare, CountShelf, MoveToShelf, PullSales, ReadSquareCatalog, TakeSquareEvent } from "./core/square/commands";
import { ConfirmMapping, ReadChart, RetryEntry, SyncBooks } from "./core/quickbooks/commands";
import type { MonthlyCosts } from "./core/quickbooks/ports";
import * as cx from "./adapters/d1/connections";
import * as sq from "./adapters/d1/square";
import * as qb from "./adapters/d1/quickbooks";
import { QuickBooksApi, QuickBooksOAuth } from "./adapters/quickbooks/quickbooks";
import { verifySquareSignature } from "./adapters/square/signature";
import { SquareApi, SquareOAuth } from "./adapters/square/square";
import { TimerPause } from "./adapters/system/system";
import { accessFor } from "./core/billing/model";
// ---- end of Square and QuickBooks connections ----

/** The admin emails, lower case. */
const adminEmails = () => (secret("ADMIN_EMAILS") ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
/** True for an address in ADMIN_EMAILS. */
const isAdmin = (email: string) => adminEmails().includes(email.trim().toLowerCase());

/** Plan id -> Stripe price id, for every plan whose price secret is set. */
function priceIds(): Record<string, string> {
  const ids: Record<string, string> = {};
  for (const plan of PLANS) {
    const id = "priceEnv" in plan ? secret(plan.priceEnv) : undefined;
    if (id) ids[plan.id] = id;
  }
  return ids;
}

/**
 * Strategy for Ask's model (D-028): the company's own connected account first, then the app's
 * ANTHROPIC_API_KEY if one is set. With neither there is no model and no Ask (D-035). A key
 * that can't be opened (the sealing secret changed) counts as broken: no model, and Connect
 * AI asks for it again.
 */
async function chatFor(secrets: D1AiSecrets, box: AesSecretBox, orgId: string): Promise<{ model: ChatModel | null; source: AskSource; provider: AiProvider | null }> {
  const conn = activeOf(await secrets.forOrg(orgId));
  if (conn) {
    try {
      const key = await box.open(conn.sealed);
      return { model: conn.provider === "openai" ? new OpenAiChat(key) : new ClaudeChat(key), source: "company", provider: conn.provider };
    } catch {
      return { model: null, source: "broken", provider: conn.provider };
    }
  }
  const appKey = secret("ANTHROPIC_API_KEY");
  return appKey ? { model: new ClaudeChat(appKey), source: "app", provider: "anthropic" } : { model: null, source: "off", provider: null };
}

/** Seals companies' AI keys. AI_KEY_SECRET if set, else the auth secret (rotating that one means reconnecting). */
function keyBox() {
  return new AesSecretBox(secret("AI_KEY_SECRET") ?? secret("BETTER_AUTH_SECRET") ?? "proofline-dev-only-key-secret");
}

/**
 * The composition root: the one place that picks adapters and hands them to the
 * core. Pages, actions and routes call wire() and use what it returns. Nothing
 * under src/app imports an adapter itself (`bun run arch` checks it).
 */
export function wire() {
  const db = drizzle<Record<string, never>>(appEnv.DB);
  const stripeKey = secret("STRIPE_SECRET_KEY");
  const gateway = stripeKey ? new StripeGateway(stripeKey) : null;
  const lookup = new D1SubscriptionLookup(db);
  const subscriptions = new D1SubscriptionWriter(db);
  const seats = new D1FoundingSeats(db);
  const users = new D1Users(db);
  const prices = priceIds();
  const log = new ConsoleLogger();
  const stripeEvents = new ApplyStripeEvent({
    lookup,
    subscriptions,
    priceIds: prices,
    freePlan: FREE_PLAN.id,
    log,
    contacts: new D1BillingContacts(db),
    mailer: mailer(),
    appName: appName(),
    appUrl: secret("BETTER_AUTH_URL") ?? "http://localhost:5173",
    priceLabel: (planId) => PLANS.find((p) => p.id === planId)?.price ?? null,
  });
  const files = new R2FileWriter(appEnv.FILES);
  // Better Auth is built the first time something asks for it, so pages that only
  // need the app's name don't pay for it.
  let built: ReturnType<typeof createAuth> | undefined;
  const auth = () => (built ??= createAuth());

  return {
    appName: appName(),
    appUrl: secret("BETTER_AUTH_URL") ?? "http://localhost:5173",
    log,

    // Sign-in
    oauthProviders: oauthProviders(),
    /** Better Auth's own endpoints: code sign-in, OAuth callbacks, sessions, sign out. */
    authHandler: (request: Request) => auth().handler(request),
    /** Query: the signed-in user for these request headers, or null. */
    currentUser: async (headers: Headers) => (await auth().api.getSession({ headers }))?.user ?? null,
    requestSignInCode: new RequestSignInCode({
      issuer: { issue: (email) => auth().api.createVerificationOTP({ body: { email, type: "sign-in" } }) },
      throttle: new D1CodeThrottle(db),
      mailer: mailer(),
      clock: new SystemClock(),
      appName: appName(),
    }),

    // Billing
    billingReady: gateway !== null && Object.keys(prices).length > 0,
    /** True when the Stripe-Signature header matches the raw body. */
    verifyStripeSignature: (body: string, header: string | null) => verifyStripeSignature(body, header, secret("STRIPE_WEBHOOK_SECRET") ?? ""),
    /** Stripe.js needs it in the browser to mount the embedded checkout. Not a secret. */
    stripePublishableKey: secret("STRIPE_PUBLISHABLE_KEY") ?? null,
    billingSummary: new D1BillingSummary(db, FREE_PLAN.id),
    /** Query: a company's subscription row, for what it may do (D-038). */
    subscriptionFor: (orgId: string) => lookup.forOrg(orgId),
    /** True for an email in ADMIN_EMAILS: Rob's own companies never pay (D-038). */
    isAdminEmail: isAdmin,
    startCheckout: new StartCheckout({ lookup, subscriptions, gateway, priceIds: prices, seats, holds: new D1SeatHolds(db), clock: new SystemClock() }),
    /** Query: founding places left (D-041). Pass a company to ignore the place its own open checkout holds. */
    foundingOffer: async (orgId?: string) => foundingOffer(await seats.count(new Date(), orgId)),
    openBillingPortal: new OpenBillingPortal({ lookup, gateway }),
    applyStripeEvent: stripeEvents,
    confirmCheckout: new ConfirmCheckout({ gateway, apply: stripeEvents }),

    // Admin tools for Rob (D-039). Every command checks ADMIN_EMAILS itself.
    adminReader: new D1AdminReader(db),
    /** Query: the unused admin invite for an address, if any. */
    openAdminInvite: (email: string) => new D1InviteLookup(db).openFor(email),
    /** Query: the admin invite a company came from, if any. */
    adminInviteFor: (orgId: string) => new D1InviteLookup(db).forOrg(orgId),
    /** Plan price in cents a month, for revenue on the admin page. */
    planPriceCents: (planId: string) => Math.round(Number((PLANS.find((p) => p.id === planId)?.price ?? "0").replace(/[^0-9.]/g, "")) * 100),
    stripeCustomerUrl: (customerId: string) => `https://dashboard.stripe.com/customers/${encodeURIComponent(customerId)}`,
    setComped: new SetComped({ isAdmin, comps: new D1CompWriter(db), log }),
    inviteDistillery: new InviteDistillery({ isAdmin, invites: new D1InviteWriter(db), mailer: mailer(), ids: new RandomIds(), clock: new SystemClock(), appName: appName(), appUrl: secret("BETTER_AUTH_URL") ?? "http://localhost:5173" }),
    acceptAdminInvite: new AcceptAdminInvite({ invites: new D1InviteWriter(db), clock: new SystemClock() }),
    extendTrial: new ExtendTrial({ isAdmin, lookup, stripe: gateway, apply: stripeEvents, clock: new SystemClock() }),
    changeSize: new ChangeSize({ isAdmin, lookup, stripe: gateway, apply: stripeEvents, priceIds: prices }),

    // Account
    renameUser: new RenameUser(users),
    // The first-run walkthrough (D-035)
    finishTour: new FinishTour({ tours: new D1TourLog(db), clock: new SystemClock() }),
    tourSeen: new D1TourSeen(db),
    setAvatar: new SetAvatar({ files, users, clock: new SystemClock() }),
    removeAvatar: new RemoveAvatar({ files, users }),
    deleteAccount: new DeleteAccount({ users, subscriptions: lookup, gateway, files }),

    // Files (R2). Everything under public/ is served at /files/<path>.
    publicFiles: new R2PublicFiles(appEnv.FILES),

    ...distillery(db, log),
  };
}

/** The distillery: companies, the plant, the ledger, agents, close and invoices. */
function distillery(db: ReturnType<typeof drizzle<Record<string, never>>>, log: ConsoleLogger) {
  const clock = new SystemClock();
  const ids = new RandomIds();
  const ledger = new d1.D1LedgerReader(db);
  const plant = new d1.D1PlantReader(db);
  const periods = new d1.D1PeriodReader(db);
  const drafts = new d1.D1DraftReader(db);
  const inputs = new d1.D1InputsReader(db);
  const team = new d1.D1TeamList(db);
  const sales = new d1.D1SalesReader(db);
  const companies = new d1.D1MyCompanies(db);
  const orgProfile = new d1.D1OrgProfile(db);
  const eventLog = new d1.D1EventLog(db);
  const plantWriter = new d1.D1PlantWriter(db);
  const catalog = new d1.D1CatalogWriter(db);
  const batches = new d1.D1BatchLog(db);
  const draftWriter = new d1.D1DraftWriter(db);
  const inputsWriter = new d1.D1InputsWriter(db);
  const periodWriter = new d1.D1PeriodWriter(db);
  const teamWriter = new d1.D1TeamWriter(db);
  const companyWriter = new d1.D1CompanyWriter(db);
  const invoices = new d1.D1InvoiceWriter(db);
  const record = new RecordEntry({ log: eventLog, periods, plant, clock });
  const orders = new D1OrderReader(db);
  const orderWriter = new D1OrderWriter(db);
  const priceLists = new D1PriceListWriter(db);
  const importFiles = new D1ImportFiles(db);
  const importWriter = new D1ImportFileWriter(db);
  const migrations = new D1MigrationReader(db);
  const migrationWriter = new D1MigrationWriter(db);
  const reverse = new ReverseEntry({ log: eventLog, ledger, periods, ids, clock });
  const reads = { ledger, plant, inputs, drafts, periods, clock };
  const agents = new RunAgents({
    ...reads,
    writer: draftWriter,
    ids,
    mailer: mailer(),
    team,
    log,
    appUrl: secret("BETTER_AUTH_URL") ?? "http://localhost:5173",
    company: async (orgId) => (await orgProfile.forOrg(orgId))?.name ?? "Your distillery",
  });
  return {
    // Square and QuickBooks (P-090 to P-092, P-100 to P-102)
    ...connections(db, log, { record, agents }),

    // Queries
    myCompanies: companies,
    orgProfile,
    teamList: team,
    keyLookup: new D1KeyLookup(db),
    secret: () => new RandomSecrets().next(),
    clientLookup: new oa.D1ClientLookup(db),
    tokenLookup: new oa.D1TokenLookup(db),
    grantList: new oa.D1GrantList(db),
    registerClient: new RegisterClient({ clients: new oa.D1ClientWriter(db), ids, clock }),
    approveClient: new ApproveClient({ clients: new oa.D1ClientLookup(db), codes: new oa.D1CodeWriter(db), clock }),
    exchangeCode: new ExchangeCode({ codes: new oa.D1CodeLookup(db), spend: new oa.D1CodeWriter(db), tokens: new oa.D1TokenWriter(db), ids, clock }),
    refreshTokens: new RefreshTokens({ tokens: new oa.D1TokenLookup(db), writer: new oa.D1TokenWriter(db), clock }),
    disconnect: new Disconnect({ grants: new oa.D1GrantList(db), writer: new oa.D1TokenWriter(db), clock }),
    keyList: new D1KeyList(db),
    keyWriter: new D1KeyWriter(db),
    createApiKey: new CreateApiKey({ keys: new D1KeyWriter(db), ids, secrets: new RandomSecrets(), clock }),
    revokeApiKey: new RevokeApiKey({ keys: new D1KeyWriter(db), list: new D1KeyList(db), clock }),
    plantReader: plant,
    ledgerReader: ledger,
    draftReader: drafts,
    inputsReader: inputs,
    periodReader: periods,
    salesReader: sales,
    now: () => clock.now(),

    // Companies and people
    createCompany: new CreateCompany({ companies: companyWriter, ids, clock }),
    updateCompany: new UpdateCompany({ companies: companyWriter }),
    seedSample: new SeedSample({ writer: new d1.D1SampleWriter(db), ids, clock }),
    inviteMember: new InviteMember({ team: teamWriter, list: team, ids, clock }),
    acceptInvites: new AcceptInvites({ team: teamWriter, list: team, clock }),
    removeMember: new RemoveMember({ team: teamWriter, list: team }),

    // Plant
    addFacility: new AddFacility({ plant: plantWriter, ids, clock }),
    addVessel: new AddVessel({ plant: plantWriter, reader: plant, ids }),
    addBarrels: new AddBarrels({ plant: plantWriter, reader: plant, ids }),
    startMash: new StartMash({ batches, log: eventLog, reader: plant, periods, ids, clock }),
    addSku: new AddSku({ catalog, reader: plant, ids }),
    moveBarrel: new MoveBarrel({ catalog }),

    // Ledger
    ids: () => ids.next(),
    recordEntry: record,
    reverseEntry: reverse,

    // Moving from another system (D-043)
    importFiles,
    recordsReader: new D1RecordsReader(db),
    zip,
    migrationReader: migrations,
    startMigration: new StartMigration({ migrations, writer: migrationWriter, plant, clock }),
    uploadImport: new UploadImport({ sheets: new SpreadsheetReader(), files: importWriter, migrations, ids, clock }),
    mapImport: new MapImport({ files: importFiles, writer: importWriter }),
    fixImportRow: new FixImportRow({ files: importFiles, writer: importWriter }),
    removeImport: new RemoveImport({ files: importFiles, writer: importWriter }),
    postImport: new PostImport({ files: importFiles, writer: importWriter, ledger, plant, plantWriter, record, clock }),
    undoImport: new UndoImport({ files: importFiles, writer: importWriter, ledger, reverse, ids, clock }),
    saveFiled: new SaveFiled({ migrations, writer: migrationWriter }),
    markOldReadOnly: new MarkOldReadOnly({ migrations, writer: migrationWriter, clock }),
    finishSwitch: new FinishSwitch({ migrations, writer: migrationWriter, files: importFiles, ledger, plant, clock }),

    /** Floor forms, sent by the phone's outbox (P-030). */
    postFloorEntries: new PostFloorEntries({ log: eventLog, batches, ledger, periods, plant, clock, logger: log }),

    // Ask's AI accounts, one per company (D-028)
    aiConnections: new D1AiConnections(db),
    connectAi: new ConnectAi({ keys: new D1AiKeyWriter(db), list: new D1AiConnections(db), box: keyBox(), check: new ProviderKeyCheck(), clock }),
    disconnectAi: new DisconnectAi({ keys: new D1AiKeyWriter(db), list: new D1AiConnections(db) }),
    chooseAi: new ChooseAi({ keys: new D1AiKeyWriter(db), list: new D1AiConnections(db) }),
    /** Query: the model Ask uses for this company, and where its key came from. */
    chatFor: (orgId: string) => chatFor(new D1AiSecrets(db), keyBox(), orgId),

    // Agents
    runAgents: agents,
    approveDraft: new ApproveDraft({ ...reads, writer: draftWriter, record, periodWriter, ids }),
    rejectDraft: new RejectDraft({ drafts, writer: draftWriter, clock }),
    editDraft: new EditDraft({ ...reads, writer: draftWriter }),
    importPosSales: new ImportPosSales({ inputs: inputsWriter, plant, ids, clock }),
    addSupplierBill: new AddSupplierBill({ inputs: inputsWriter, plant, ids, clock }),

    // Close
    closeMonth: new CloseMonth({ ledger, plant, drafts, periods, writer: periodWriter, clock }),
    markFiled: new MarkFiled({ periods, writer: periodWriter, clock }),

    // Orders, price lists and costs (D-046)
    orderReader: orders,
    costRates: new D1CostRateReader(db),
    tillSales: new D1TillSales(db),
    saveOrder: new SaveOrder({ orders, sales, plant, ledger, writer: orderWriter, ids, clock }),
    cancelOrder: new CancelOrder({ orders, writer: orderWriter }),
    deliverOrder: new DeliverOrder({ orders, sales, plant, ledger, writer: orderWriter, invoices, record, clock }),
    savePriceList: new SavePriceList({ orders, plant, writer: priceLists, ids }),
    assignPriceList: new AssignPriceList({ orders, sales, writer: priceLists }),
    setCostRates: new SetCostRates({ plant, writer: new D1CostRateWriter(db) }),
    repriceSku: new RepriceSku({ catalog, reader: plant }),

    // Sales
    addCustomer: new AddCustomer({ customers: new d1.D1CustomerWriter(db), ids, clock }),
    changeCustomer: new ChangeCustomer({ customers: new d1.D1CustomerWriter(db), sales }),
    saveInvoice: new SaveInvoice({ invoices, sales, plant, ids, clock }),
    issueInvoice: new IssueInvoice({ invoices, sales, plant, record, ids }),
    markInvoicePaid: new MarkInvoicePaid({ invoices, sales }),
    voidInvoice: new VoidInvoice({ invoices, sales, ledger, log: eventLog, ids, clock }),
  };
}

// ---- Square and QuickBooks connections ----
const envOf = (v: string | undefined): "sandbox" | "production" | null => (v === "sandbox" || v === "production" ? v : null);

/** Square and QuickBooks: each is off until its secrets are set, and every page says so plainly. */
function connections(db: ReturnType<typeof drizzle<Record<string, never>>>, log: ConsoleLogger, shared: { record: RecordEntry; agents: RunAgents }) {
  const clock = new SystemClock();
  const ids = new RandomIds();
  const box = keyBox();
  const appUrl = (secret("BETTER_AUTH_URL") ?? "http://localhost:5173").replace(/\/$/, "");
  const lookup = new cx.D1Connections(db);
  const writer = new cx.D1ConnectionWriter(db);
  const states = new cx.D1StateWriter(db);
  const stateLookup = new cx.D1States(db);
  const orgProfile = new d1.D1OrgProfile(db);
  const ledger = new d1.D1LedgerReader(db);
  const plant = new d1.D1PlantReader(db);
  const periods = new d1.D1PeriodReader(db);
  const subscriptions = new D1SubscriptionLookup(db);
  /** Syncing is work, so it stops for a company whose plan lapsed (D-038) and catches up when it's back. */
  const writable = async (orgId: string) => {
    const [org, sub] = await Promise.all([orgProfile.forOrg(orgId), subscriptions.forOrg(orgId)]);
    return org !== null && accessFor(org, sub, clock.now()).writable;
  };

  const [squareEnv, appId, appSecret] = [envOf(secret("SQUARE_ENV")), secret("SQUARE_APP_ID"), secret("SQUARE_APP_SECRET")];
  const [qboEnv, clientId, clientSecret] = [envOf(secret("QBO_ENV")), secret("QBO_CLIENT_ID"), secret("QBO_CLIENT_SECRET")];
  const desks: Partial<Record<Provider, { env: string; desk: TokenDesk & SignInLink }>> = {
    ...(squareEnv && appId && appSecret ? { square: { env: squareEnv, desk: new SquareOAuth({ env: squareEnv, appId, appSecret, redirectUrl: `${appUrl}/api/square/callback` }) } } : {}),
    ...(qboEnv && clientId && clientSecret ? { quickbooks: { env: qboEnv, desk: new QuickBooksOAuth({ clientId, clientSecret, redirectUrl: `${appUrl}/api/quickbooks/callback`, now: () => clock.now() }) } } : {}),
  };
  const access = new OpenAccess({ desks, lookup, writer, lease: new cx.D1RefreshLease(db), box, ids, clock, pause: new TimerPause() });

  // Square
  const squareApi = new SquareApi(squareEnv ?? "sandbox");
  const setups = new sq.D1SquareSetup(db);
  const setupWriter = new sq.D1SquareSetupWriter(db);
  const booked = new sq.D1BookedOrders(db);
  const shelfReader = new sq.D1Shelf(db);
  const shelfWriter = new sq.D1ShelfWriter(db);
  const catalog = new ReadSquareCatalog({ access, connections: lookup, catalog: squareApi, setups, writer: setupWriter, clock });
  const booker = new BookOrders({ booked, book: new sq.D1OrderBook(db), shelf: shelfWriter, shelfReader, setups, plant, periods, agents: shared.agents, ids, clock });
  const pull = new PullSales({ access, connections: lookup, sales: squareApi, setups, writer: setupWriter, booker, catalog, writable, clock });

  // QuickBooks
  const qboApi = new QuickBooksApi(qboEnv ?? "sandbox", log);
  const books = new qb.D1BooksSetup(db);
  const booksWriter = new qb.D1BooksSetupWriter(db);
  const links = new qb.D1Links(db);
  const notes = new qb.D1LinkNotes(db);
  // The costing side replaces this Null Object with the real month's cost of goods.
  const monthlyCosts: MonthlyCosts = new D1MonthlyCosts(db);
  const sync = new SyncBooks({ access, connections: lookup, setups: books, links, claims: new qb.D1LinkClaims(db), notes, parties: qboApi, entries: qboApi, costs: monthlyCosts, sales: new d1.D1SalesReader(db), drafts: new d1.D1DraftReader(db), inputs: new d1.D1InputsReader(db), ledger, periods, plant, profile: orgProfile, writable, ids, clock });

  return {
    /** Which connections their secrets switch on, and against which environment. */
    connectionEnv: { square: desks.square?.env ?? null, quickbooks: desks.quickbooks?.env ?? null },
    connectionLookup: lookup,
    startConnect: new StartConnect({ desks, states, secrets: new RandomSecrets(), clock }),
    finishConnect: new FinishConnect({ desks, states, stateLookup, companies: new d1.D1MyCompanies(db), lookup, writer, box, ids, clock, log }),
    disconnectAccount: new DisconnectAccount({ desks, lookup, writer, box, log }),
    /** The timer's work, every five minutes. */
    checkConnections: new CheckConnections({
      envs: { ...(desks.square ? { square: desks.square.env } : {}), ...(desks.quickbooks ? { quickbooks: desks.quickbooks.env } : {}) },
      lookup,
      checks: writer,
      jobs: { square: (orgId) => pull.execute({ orgId, by: null }), quickbooks: (orgId) => sync.execute({ orgId, by: null }) },
      clock,
      log,
    }),

    // Square
    /** True when Square signed this body for our webhook address. */
    verifySquareSignature: (body: string, header: string | null) => verifySquareSignature({ body, header, key: secret("SQUARE_WEBHOOK_SIGNATURE_KEY") ?? "", url: `${appUrl}/api/square/webhook` }),
    squareSetup: setups,
    squareOrders: booked,
    readSquareCatalog: catalog,
    confirmSquare: new ConfirmSquare({ connections: lookup, setups, writer: setupWriter, plant, booker, clock }),
    pullSales: pull,
    takeSquareEvent: new TakeSquareEvent({ env: squareEnv ?? "", access, connections: lookup, connectionWriter: writer, sales: squareApi, setups, booker, pull, writable }),
    shelfReader,
    moveToShelf: new MoveToShelf({ record: shared.record, plant, ledger }),
    countShelf: new CountShelf({ shelf: shelfReader, writer: shelfWriter, ledger, plant, ids, clock }),

    // QuickBooks
    booksSetup: books,
    bookLinks: links,
    monthlyCosts,
    readChart: new ReadChart({ access, connections: lookup, chart: qboApi, writer: booksWriter, clock }),
    confirmMapping: new ConfirmMapping({ connections: lookup, setups: books, writer: booksWriter, clock }),
    retryEntry: new RetryEntry({ connections: lookup, links, notes }),
    syncBooks: sync,
  };
}
// ---- end of Square and QuickBooks connections ----
