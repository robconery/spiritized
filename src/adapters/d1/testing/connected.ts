import { RunAgents } from "../../../core/agents/commands";
import { DisconnectAccount, FinishConnect, OpenAccess, StartConnect } from "../../../core/connections/commands";
import type { Provider } from "../../../core/connections/model";
import { type Actor, RecordEntry, ReverseEntry } from "../../../core/floor/commands";
import type { NewEvent } from "../../../core/ledger/model";
import { ConfirmMapping, ReadChart, RetryEntry, SyncBooks } from "../../../core/quickbooks/commands";
import { BookOrders, ConfirmSquare, CountShelf, MoveToShelf, PullSales, ReadSquareCatalog, TakeSquareEvent } from "../../../core/square/commands";
import { CountingIds, FakeBooks, FakeCosts, FakeDesk, FakeSquare, MovingClock, NoPause, PlainBox } from "../../../core/testing/connections";
import * as cx from "../connections";
import * as d1 from "../distillery";
import * as qb from "../quickbooks";
import * as sq from "../square";
import { testDb } from "./sqlite";

/** True once the migration with the connection tables is in migrations/. */
export const hasConnectionTables = testDb().sqlite.prepare("select 1 from sqlite_master where name = 'connection'").get() !== undefined;

const quiet = { info: () => undefined, warn: () => undefined, error: () => undefined };

/** Two distilleries on a real SQLite with the real commands, and pretend Square and QuickBooks accounts behind them. */
export function connectedWorld(at = "2026-12-24T20:00:00Z") {
  const t = testDb();
  const { db, sqlite } = t;
  const clock = new MovingClock(new Date(at));
  const ids = new CountingIds();
  const box = new PlainBox();
  const quickly = 30 * 86_400_000;
  const desks = { square: { env: "sandbox", desk: new FakeDesk(clock, { externalId: "M1", lifeMs: quickly }) }, quickbooks: { env: "sandbox", desk: new FakeDesk(clock, { externalId: null, lifeMs: 3_600_000 }) } };
  const lookup = new cx.D1Connections(db);
  const writer = new cx.D1ConnectionWriter(db);
  const states = new cx.D1States(db);
  const stateWriter = new cx.D1StateWriter(db);
  let secretNo = 0;
  const secrets = { next: () => `secret-${++secretNo}` };
  const access = new OpenAccess({ desks, lookup, writer, lease: new cx.D1RefreshLease(db), box, ids, clock, pause: new NoPause() });
  const ledger = new d1.D1LedgerReader(db);
  const plant = new d1.D1PlantReader(db);
  const periods = new d1.D1PeriodReader(db);
  const drafts = new d1.D1DraftReader(db);
  const inputs = new d1.D1InputsReader(db);
  const record = new RecordEntry({ log: new d1.D1EventLog(db), periods, plant, clock });
  const agents = new RunAgents({ ledger, plant, inputs, drafts, periods, clock, writer: new d1.D1DraftWriter(db), ids, mailer: { send: async () => true }, team: new d1.D1TeamList(db), log: quiet, appUrl: "https://test", company: async () => "Test" });
  const lapsed = new Set<string>();
  const writable = async (orgId: string) => !lapsed.has(orgId);

  const square = new FakeSquare();
  const setups = new sq.D1SquareSetup(db);
  const setupWriter = new sq.D1SquareSetupWriter(db);
  const booked = new sq.D1BookedOrders(db);
  const shelf = new sq.D1Shelf(db);
  const shelfWriter = new sq.D1ShelfWriter(db);
  const readCatalog = new ReadSquareCatalog({ access, connections: lookup, catalog: square, setups, writer: setupWriter, clock });
  const booker = new BookOrders({ booked, book: new sq.D1OrderBook(db), shelf: shelfWriter, shelfReader: shelf, setups, plant, periods, agents, ids, clock });
  const pull = new PullSales({ access, connections: lookup, sales: square, setups, writer: setupWriter, booker, catalog: readCatalog, writable, clock });

  const books = new FakeBooks();
  const costs = new FakeCosts();
  const booksSetup = new qb.D1BooksSetup(db);
  const booksWriter = new qb.D1BooksSetupWriter(db);
  const links = new qb.D1Links(db);
  const notes = new qb.D1LinkNotes(db);

  const company = (id: string) => {
    sqlite.exec(`insert into user (id, name, email, created_at, updated_at) values ('u-${id}', 'Owner ${id}', '${id}@test.example', 0, 0)`);
    sqlite.exec(`insert into org (id, name, sample, comped, owner_id, invoice_prefix, created_at) values ('${id}', '${id}', 0, 1, 'u-${id}', '${id.toUpperCase()}', 0)`);
    sqlite.exec(`insert into membership (org_id, user_id, role, created_at) values ('${id}', 'u-${id}', 'owner', 0)`);
    sqlite.exec(`insert into facility (id, org_id, name, kind, created_at) values ('${id}-dsp', '${id}', 'Distillery', 'dsp', 0), ('${id}-room', '${id}', 'Tasting room', 'tasting_room', 1)`);
    sqlite.exec(`insert into sku (id, org_id, code, name, size_ml, proof, price_cents, created_at) values ('${id}-rum', '${id}', 'SLR-750', 'Silver Rum', 750, 80, 2400, 0), ('${id}-gin', '${id}', 'GIN-750', 'Reef Gin', 750, 90, 3000, 0)`);
  };
  company("a");
  company("b");
  const owner = (id = "a"): Actor => ({ orgId: id, userId: `u-${id}`, name: `Owner ${id}`, role: "owner" });

  const world = {
    ...t,
    clock,
    ids,
    desks,
    lookup,
    writer,
    states,
    stateWriter,
    access,
    ledger,
    drafts,
    inputs,
    lapsed,
    square,
    setups,
    booked,
    shelf,
    pull,
    books,
    costs,
    links,
    booksSetup,
    owner,
    agents,
    record,
    undo: new ReverseEntry({ log: new d1.D1EventLog(db), ledger, periods, ids, clock }),
    start: new StartConnect({ desks, states: stateWriter, secrets, clock }),
    finish: new FinishConnect({ desks, states: stateWriter, stateLookup: states, companies: new d1.D1MyCompanies(db), lookup, writer, box, ids, clock, log: quiet }),
    disconnect: new DisconnectAccount({ desks, lookup, writer, box, log: quiet }),
    readCatalog,
    confirmSquare: new ConfirmSquare({ connections: lookup, setups, writer: setupWriter, plant, booker, clock }),
    event: new TakeSquareEvent({ env: "sandbox", access, connections: lookup, connectionWriter: writer, sales: square, setups, booker, pull, writable }),
    move: new MoveToShelf({ record, plant, ledger }),
    count: new CountShelf({ shelf, writer: shelfWriter, ledger, plant, ids, clock }),
    readChart: new ReadChart({ access, connections: lookup, chart: books, writer: booksWriter, clock }),
    confirmMapping: new ConfirmMapping({ connections: lookup, setups: booksSetup, writer: booksWriter, clock }),
    retry: new RetryEntry({ connections: lookup, links, notes }),
    sync: new SyncBooks({ access, connections: lookup, setups: booksSetup, links, claims: new qb.D1LinkClaims(db), notes, parties: books, entries: books, costs, sales: new d1.D1SalesReader(db), drafts, inputs, ledger, periods, plant, profile: new d1.D1OrgProfile(db), writable, ids, clock }),

    /** Signs in to a provider the way a browser does. */
    async connect(provider: Provider, org = "a", externalId: string | null = null) {
      const url = await world.start.execute({ who: owner(org), provider });
      await world.finish.execute({ provider, user: { id: `u-${org}`, name: `Owner ${org}` }, state: new URL(url).searchParams.get("state") as string, code: "code", externalId });
    },
    async post(org: string, events: NewEvent[]) {
      await record.execute({ who: owner(org), events });
    },
  };
  return world;
}
