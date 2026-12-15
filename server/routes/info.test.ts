import { describe, test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { INFO_CARD_COLLECTION } from "atproto-info";
import { createInfoCards } from "./info.ts";

const PDS = "http://pds.test";
const REPO = "alice.test";
const CONTEXT = "example-event";

/** One `listRecords` entry: a valid info card for `context`. */
function cardEntry(n: number, context = CONTEXT) {
  return {
    uri: `at://did:plc:alice/${INFO_CARD_COLLECTION}/card-${n}`,
    cid: `cid-${n}`,
    value: {
      $type: INFO_CARD_COLLECTION,
      context,
      section: "Arena",
      order: n,
      title: `Card ${n}`,
      createdAt: "2027-01-01T09:00:00.000Z",
    },
  };
}

/** Replaces `fetch` with a PDS that always answers with `records`. */
function mockPds(t: TestContext, records: unknown[]) {
  return t.mock.method(globalThis, "fetch", async () =>
    Response.json({ records }),
  );
}

/** A clock the test moves by hand. */
function fakeClock() {
  let time = 0;
  return {
    now: () => time,
    advance: (ms: number) => {
      time += ms;
    },
  };
}

describe("getInfoCards", () => {
  test("returns the cards for the context only", async (t) => {
    mockPds(t, [cardEntry(1), cardEntry(2, "other-event"), cardEntry(3)]);
    const getInfoCards = createInfoCards();

    const cards = await getInfoCards(CONTEXT, PDS, REPO);

    assert.deepEqual(
      cards.map((card) => card.value.title),
      ["Card 1", "Card 3"],
    );
  });

  test("returns nothing without asking the PDS when it is not configured", async (t) => {
    const fetch = mockPds(t, [cardEntry(1)]);
    const getInfoCards = createInfoCards();

    assert.deepEqual(await getInfoCards(CONTEXT, undefined, REPO), []);
    assert.deepEqual(await getInfoCards(CONTEXT, PDS, undefined), []);
    assert.equal(fetch.mock.callCount(), 0);
  });
});

describe("cache", () => {
  test("asks the PDS once for calls within the time limit", async (t) => {
    const fetch = mockPds(t, [cardEntry(1)]);
    const clock = fakeClock();
    const getInfoCards = createInfoCards({ ttlMs: 60_000, now: clock.now });

    const first = await getInfoCards(CONTEXT, PDS, REPO);
    clock.advance(59_999);
    const second = await getInfoCards(CONTEXT, PDS, REPO);

    assert.equal(fetch.mock.callCount(), 1);
    assert.deepEqual(second, first);
  });

  test("asks the PDS again when the time limit has passed", async (t) => {
    const fetch = mockPds(t, [cardEntry(1)]);
    const clock = fakeClock();
    const getInfoCards = createInfoCards({ ttlMs: 60_000, now: clock.now });

    await getInfoCards(CONTEXT, PDS, REPO);
    clock.advance(60_000);
    await getInfoCards(CONTEXT, PDS, REPO);

    assert.equal(fetch.mock.callCount(), 2);
  });

  test("shows changes in the PDS after the time limit", async (t) => {
    const fetch = mockPds(t, [cardEntry(1)]);
    const clock = fakeClock();
    const getInfoCards = createInfoCards({ ttlMs: 60_000, now: clock.now });

    await getInfoCards(CONTEXT, PDS, REPO);
    fetch.mock.mockImplementation(async () =>
      Response.json({ records: [cardEntry(1), cardEntry(2)] }),
    );
    clock.advance(60_000);
    const cards = await getInfoCards(CONTEXT, PDS, REPO);

    assert.equal(cards.length, 2);
  });

  test("keeps each context separately", async (t) => {
    const fetch = mockPds(t, [cardEntry(1), cardEntry(2, "other-event")]);
    const getInfoCards = createInfoCards();

    const one = await getInfoCards(CONTEXT, PDS, REPO);
    const other = await getInfoCards("other-event", PDS, REPO);

    assert.equal(fetch.mock.callCount(), 2);
    assert.deepEqual(
      [one[0]?.value.title, other[0]?.value.title],
      ["Card 1", "Card 2"],
    );
  });

  test("does not cache errors: the next call asks the PDS again", async (t) => {
    const fetch = mockPds(t, [cardEntry(1)]);
    fetch.mock.mockImplementationOnce(async () => {
      throw new TypeError("fetch failed");
    });
    const getInfoCards = createInfoCards();

    await assert.rejects(getInfoCards(CONTEXT, PDS, REPO));
    const cards = await getInfoCards(CONTEXT, PDS, REPO);

    assert.equal(cards.length, 1);
    assert.equal(fetch.mock.callCount(), 2);
  });

  test("each createInfoCards has its own cache", async (t) => {
    const fetch = mockPds(t, [cardEntry(1)]);

    await createInfoCards()(CONTEXT, PDS, REPO);
    await createInfoCards()(CONTEXT, PDS, REPO);

    assert.equal(fetch.mock.callCount(), 2);
  });
});
