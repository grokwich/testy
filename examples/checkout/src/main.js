import { DefaultFormatter, GraphFormatter, ValidationError } from '@grokwich/testy';
import { applyCoupon, placeOrder } from './checkout.js';

// `pnpm demo` shows the tree report; `pnpm demo --steps` shows the numbered step list
const formatter = process.argv.includes('--steps') ? DefaultFormatter : GraphFormatter;

const items = [
    { sku: "KB-01", name: "Keyboard", price: 89, qty: 1 },
    { sku: "MS-02", name: "Mouse", price: 25, qty: 2 }
];

function scenario(title, fn) {
    console.log(`\n=== ${title} ===`);
    try {
        console.log("ok:", JSON.stringify(fn()));
    } catch (error) {
        // In fail-fast mode (the default) a failed check throws a ValidationError
        // carrying every evaluated sub-expression; format it for display
        if (error instanceof ValidationError) {
            console.log(formatter.format(error));
        } else {
            throw error;
        }
    }
}

scenario("Coupon above the allowed discount", () =>
    applyCoupon({ id: "A-1001", items }, { code: "HALFOFF+", percent: 0.6 }));

scenario("Guest checkout without a customer", () =>
    placeOrder({ id: "A-1002", items, total: 139, discount: 0 }, null));

scenario("Total does not match the line items", () =>
    placeOrder({ id: "A-1003", items, total: 120, discount: 10 }, { email: "ada@example.com" }));

scenario("A valid order", () =>
    placeOrder({ id: "A-1004", items, total: 129, discount: 10 }, { email: "ada@example.com" }));
