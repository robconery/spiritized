# QuickBooks Online: invoices, bills and month-end entries

Connects a distillery's QuickBooks Online company so what is already in Proofline doesn't get typed again. It sends:

| In Proofline | In QuickBooks |
| --- | --- |
| An issued invoice | An Invoice, voided there when it is voided here |
| An approved supplier receipt | A Bill |
| A closed month's cost of goods | A JournalEntry |
| A closed month's federal excise | A JournalEntry that accrues what is owed |

Proofline never pays a bill, files a return or changes an entry it didn't make.

Until the three secrets below are set, the Connections page says QuickBooks is waiting to be turned on, and nothing else changes.

| Secret | What it is |
| --- | --- |
| `QBO_ENV` | `sandbox` or `production` |
| `QBO_CLIENT_ID` | The app's Client ID for that environment |
| `QBO_CLIENT_SECRET` | The app's Client Secret for that environment |

Each company's QuickBooks tokens are sealed with `AI_KEY_SECRET`. Changing it later means every company connects again.

One Intuit app serves every distillery. You make it once; each owner then presses Connect QuickBooks in Proofline.

## 1. Make the app

1. Sign in at [developer.intuit.com](https://developer.intuit.com) and make a developer account if you don't have one. It comes with a sandbox company.
2. Open **My Hub**, then **App dashboard**, and create an app called Proofline.
3. Pick the **QuickBooks Online and Payments** platform and the scope `com.intuit.quickbooks.accounting`. Proofline needs no other scope.

## 2. Set the redirect URLs

In the app open **Settings**, then **Redirect URIs**. There is a Development tab and a Production tab.

| Tab | Redirect URL |
| --- | --- |
| Production | `https://proofline.tools/api/quickbooks/callback` |
| Development | `http://localhost:5173/api/quickbooks/callback` |

They have to match `BETTER_AUTH_URL` plus `/api/quickbooks/callback` exactly. Production needs https and a real domain.

There is no webhook to add. Proofline sends to QuickBooks and doesn't listen to it.

## 3. Set the secrets

Under **Keys and credentials** copy the Client ID and Client Secret. Development keys only work with sandbox companies, production keys only with real ones.

On your machine, put them in `.dev.vars` with `QBO_ENV=sandbox` and restart `bun run dev`.

In production:

```bash
for s in QBO_ENV QBO_CLIENT_ID QBO_CLIENT_SECRET; do bunx wrangler secret put $s --name proofline; done
```

All three have to exist before the next deploy, even when you aren't using QuickBooks yet. A blank value is fine and keeps it off. See [Deploy](deploy.md#square-and-quickbooks-secrets).

## 4. Try it in the sandbox

1. In Proofline, as the owner, open **Connections**, then **QuickBooks**, and press **Connect QuickBooks**. Pick the sandbox company.
2. Check the accounts. The sandbox company has no excise accounts; add an Expense account called Excise tax and an Other Current Liability account called Federal excise payable in QuickBooks, then press **Read accounts again**.
3. Pick the date to send from and confirm.
4. Compare a few entries on both sides.

Look hard at these the first time. They were built from Intuit's documentation and pretend responses, and no real company has answered yet:

- [ ] The owner comes back to Proofline connected, with the right company
- [ ] An invoice arrives with the right customer, lines, total and date
- [ ] Voiding it in Proofline voids it in QuickBooks
- [ ] A supplier receipt arrives as a Bill on the right accounts
- [ ] The excise entry for a closed month matches the 5000.24 figure
- [ ] Pressing Sync now twice makes nothing twice
- [ ] An okina or an accent in a name goes through (Intuit's docs say US companies take ISO-8859-1 text only)
- [ ] The connection still works the next day, after the tokens have changed
- [ ] Disconnecting in Proofline removes it under Apps in QuickBooks

## 5. Get production keys

Intuit holds the production keys back until two forms are done. Do this early, because the second is checked by Intuit.

1. In the app open **Keys and credentials**, then **Production**.
2. Fill in **App details** (Intuit says about 30 minutes):
   - An email you read
   - End-user license agreement: `https://proofline.tools/terms`
   - Privacy policy: `https://proofline.tools/privacy`
   - Host domain: `proofline.tools`
   - Launch URL: `https://proofline.tools/app/connections/quickbooks`
   - Disconnect URL: `https://proofline.tools/app/connections/quickbooks`
   - Connect or reconnect URL: `https://proofline.tools/app/connections/quickbooks`
   - Category, regulated industries and hosting regions. Alcohol is a regulated trade, so read that question with care.
3. Under **Compliance**, answer the **App assessment questionnaire**. These describe the app as built:
   - It uses OAuth 2 with a state value that works once and expires.
   - Access and refresh tokens are encrypted before they are stored and never reach the browser or a log.
   - It refreshes a token before it expires, keeps the newest refresh token, and asks for a new sign-in when Intuit says the old one is over.
   - It logs Intuit's `intuit_tid` when a request is refused.
   - It retries a failed entry up to six times with growing waits, and reuses the same request ID so nothing is made twice.
   - It asks only for the accounting scope and stores accounts, IDs and amounts it sent. No payroll, card or bank data.
4. When Intuit approves, turn on **Show credentials** and copy the production Client ID and Secret.
5. Set the three secrets with `QBO_ENV` as `production`, and check that the production redirect URL is saved.

A listing on the QuickBooks App Store is optional and has its own review.

## How it behaves

- **Accounts come first.** Proofline proposes one for each kind of entry. Nothing is sent until someone who can approve confirms them.
- **The start date** keeps older entries out, so what is already in the books doesn't show up twice.
- **Excise and cost of goods wait for the month to be closed.** Entries that change after a month is reopened and closed again are updated.
- **When it runs.** Every five minutes, when the QuickBooks page opens with something waiting, and on Sync now.
- **When something fails** the page says what happened and how to fix it. Proofline tries again after 2, 4, 8 minutes and so on, six times. After that it waits for Try again.
- **Changed in QuickBooks?** If someone edited Proofline's entry there, Proofline leaves it alone and says so. Try again puts Proofline's numbers back.
- **A receipt undone in Proofline** after its Bill went across is flagged. Delete the Bill in QuickBooks yourself.
- **Invoice numbers** carry over only when Custom transaction numbers is on in QuickBooks. Otherwise the Proofline number goes in the invoice's private note.
- **Payments** aren't sent either way. Record them where you receive the money.
- **The connection renews itself.** It ends if nothing uses it for 100 days, and Intuit asks for a new sign-in at least every five years.

## Where this comes from

Checked in December 2026:

- [OAuth 2.0](https://developer.intuit.com/app/developer/qbo/docs/develop/authentication-and-authorization/oauth-2.0), [token questions](https://developer.intuit.com/app/developer/qbo/docs/develop/authentication-and-authorization/faq), [redirect URIs](https://developer.intuit.com/app/developer/qbo/docs/develop/authentication-and-authorization/set-redirect-uri), [discovery document](https://developer.api.intuit.com/.well-known/openid_configuration)
- [REST features, request IDs](https://developer.intuit.com/app/developer/qbo/docs/learn/rest-api-features), [fields and character sets](https://developer.intuit.com/app/developer/qbo/docs/learn/learn-basic-field-definitions), [limits](https://developer.intuit.com/app/developer/qbo/docs/learn/limits-and-throttles), [minor versions](https://developer.intuit.com/app/developer/qbo/docs/learn/explore-the-quickbooks-online-api/minor-versions), [error codes](https://developer.intuit.com/app/developer/qbo/docs/develop/troubleshooting/error-codes)
- [Invoice](https://developer.intuit.com/app/developer/qbo/docs/api/accounting/all-entities/invoice), [Bill](https://developer.intuit.com/app/developer/qbo/docs/api/accounting/all-entities/bill), [JournalEntry](https://developer.intuit.com/app/developer/qbo/docs/api/accounting/all-entities/journalentry), [Account](https://developer.intuit.com/app/developer/qbo/docs/api/accounting/all-entities/account)
- [Publishing and production keys](https://developer.intuit.com/app/developer/qbo/docs/go-live/publish-app)
