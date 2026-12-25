# Money and stock rules

**Units.** Money is stored in cents, unit cost in 1/1000 of a cent, and quantity in thousandths, all as whole numbers.

**Stock.** Every change is a row in `inventory_movements`, which cannot be edited or deleted. A trigger updates the batch and the branch balance in the same transaction, and neither can go below zero. Sales use the batch that expires first and skip expired stock.

**Checkout.** The server works out every price again and refuses the bill if the total differs. The sale, stock, payment, drawer, points and credit entries save together or not at all. Each bill has one key, so sending it twice returns the first sale.

**Selling price.** Never taken from MRP, and never above it. An edit to a price by someone who cannot approve takes the product off sale until it is approved.

**Returns.** Value is shared out so that returning everything refunds exactly what was paid. Points used come back, points earned are taken back, and money owed on credit is reduced before any payout. If the customer has already spent the earned points, the balance goes below zero and later points fill it.

**Points.** Nothing is earned or used until the owner approves the rules. Older points are used first.

**Receipt.** "Retail price" is the MRP, or the normal selling price when there is no MRP. "Our price" is what was charged. The savings box is the difference, including discounts, and is left off when nothing was saved.

**Bill payments.** The bill amount is the provider's money. Reports count only commission and service charges as income.

**Profit.** Net sales (after returns, points used and tax) less cost of goods, plus service income, less recorded expenses and written-off stock. Bills with an unknown purchase cost are counted and flagged.

**Drawers.** One per person per branch. Cash cannot be paid out beyond what the drawer holds.

**Offline.** The current bill stays on the phone, but nothing is sold, queued or sent later without a connection.

**Supervisor approval.** A supervisor signs in for that one action. It covers discounts above the limit, custom and wholesale prices, credit and refunds.

**Quick PIN.** Staff can set a 4-digit PIN. It only reopens a session that began with a password on that device; it can never sign in on a new device. With a PIN set, a device locks after 10 minutes without use (30 on the server) and stays known for 7 days. Five wrong PINs end the session and the password is needed. Resetting someone's password removes their PIN.
