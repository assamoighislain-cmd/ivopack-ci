# Project memory

## Product intent & audience

- IVOPACK ERP — order management system for a packaging/bottling business.
- Orders contain product lines; products relate to packs × bottles per pack; closures (fermetures) are catalog items attached to orders.
- Users are French-speaking internal staff; UI is in French.

## Brand personality & voice

- Not yet established; defaults to functional ERP language.

## Visual design & UX direction

- Order form: per-product-line configuration preferred over order-level settings — e.g., closure selection moved from one global field to a dropdown on each product line ("Fermeture", default "none").
- Derived quantities are auto-calculated where possible (1 closure per bottle = packs × bottles per pack) rather than manually entered.
- Closures chosen per line appear in the saved order detail with their price and quantity, consistent with existing order-detail rendering.

## Decisions, constraints & rationale

- Stack: Vite + React on Node.js; project starter scaffold.
- Dependency management migrated to bun after npm install failures.
- Fixed a dependency conflict blocking all installs: Vite 8 requires esbuild 0.27+ but project pinned esbuild 0.25; esbuild bumped to unblock install/typecheck.
- Closure quantity rule: 1 closure per bottle (packs × bottles/pack) per product line.
- Closures are added to the saved order with price + quantity at submission, matching prior order-detail behavior.

## Open questions & assumptions

- Assumption: closure type and quantity apply only to bottle-based products; unclear how non-bottle lines handle closures.
- No stated rule for editing/removing a chosen closure after order creation.
- Whether closure per-unit pricing can vary per order line (e.g., discounts) is unknown.