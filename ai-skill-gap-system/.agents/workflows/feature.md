# Feature Workflow

1. Confirm target feature module in `backend/core-api-backend/src/modules/<feature>/` and `frontend/admin-web-dashboard/src/features/<feature>/`.
2. Implement backend endpoints/services without breaking existing OpenAPI contracts.
3. Implement frontend view/CSS/JS inside the corresponding feature folder and register in `index.html` / `template-loader.js`.
4. Run `skill-lens-qa` checks before reporting completion.
