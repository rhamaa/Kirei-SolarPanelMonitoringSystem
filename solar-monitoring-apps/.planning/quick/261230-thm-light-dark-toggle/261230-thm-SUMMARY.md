---
status: complete
---
# Summary 261230-thm

- Header button switches between light and dark (`components/dashboard/ThemeToggle.tsx`).
- The device setting decides until a person picks; the pick is kept in this browser's `localStorage`.
- `lib/theme.ts` holds the script that applies a remembered pick before first paint.
- Colour tokens now use `light-dark()`, so each token is defined once.
