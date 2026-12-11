# Kitty compared with the old Plaid app

The old app is on `main`; Kitty is on `rework/endute-supabase`. Nothing but git history and the
bank logos carried over.

## At a glance

|                     | Old app (`main`)                                                                  | Kitty                                                       |
| ------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Bank data           | Plaid                                                                             | Endute Connect, read-only                                   |
| Runs on             | An Express server, a webhook server and Redis, all on your laptop, plus the phone | Supabase, plus the phone. The laptop can be off             |
| Updates             | When the app asks, with the servers running                                       | Every 2 hours, and whenever you pull to refresh             |
| Sign-in             | Email and password                                                                | Emailed link, no password                                   |
| Linking a bank      | Inside the app                                                                    | In the Endute portal, approved in your banking app          |
| Expo / React Native | 52 / 0.76                                                                         | 57 / 0.86                                                   |
| Tests               | 1                                                                                 | 154 app, 43 server and 81 database tests, plus device flows |

## What's new

- **Pockets with monthly budgets.** The old "spending pots" held a name, an amount and a list of
  transactions you added by hand. Kitty works out what's spent and left each month by itself.
- **"Every time" rules.** Move one Tesco payment and future ones follow, with the option to move
  past ones too.
- **Every payment is in a pocket.** Anything without a rule goes to Other, so totals add up.
- **Transfers and card repayments don't count as spending**, so paying off a card isn't counted twice.
- **Savings buckets** with a target and an estimated finish date.
- **Search and filters** across all transactions.
- **Renewal reminders** before a bank's access runs out.
- **Dark mode, large text and VoiceOver support.**
- **Opens offline** on the last known numbers.

## Security

|                        | Old app                                | Kitty                                          |
| ---------------------- | -------------------------------------- | ---------------------------------------------- |
| Bank access tokens     | Handled by the phone                   | Never leave the server                         |
| Who can read your rows | Whatever the server allowed            | The database itself enforces it, for every row |
| Admin database key     | The sample settings put one in the app | Only on the server                             |

## What the old app had that Kitty doesn't

- Linking and removing banks inside the app. Endute only allows it in its portal.

## Known gaps

- **No automatic sorting** beyond "every time" rules. AI sorting was dropped on 11 Dec 2026.
- **Merchant logos** are initials. A logo service would see which shops you use.
- **Refunds** don't reduce a pocket's total.
- **A pocket chosen for a pending payment** is lost if the bank renames the shop when it clears.
- **One user.** The Endute key returns only its owner's accounts.
- **The budget month** starts on the 1st. The database supports a payday start; there's no setting yet.
- **Endute's sandbox and one failed Lloyds attempt** still sit in the Endute account, and Kitty
  ignores them.

## Running costs

|                 | Cost                                                          |
| --------------- | ------------------------------------------------------------- |
| Endute Connect  | £3.99 a month, up to 5 accounts                               |
| Supabase        | £0, if the project is on the free plan                        |
| AI              | £0, not used                                                  |
| Apple Developer | Only for TestFlight, on the existing KERENLABS LTD membership |
| **Total**       | **About £4 a month**                                          |
