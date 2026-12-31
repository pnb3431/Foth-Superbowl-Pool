# Foth Super Bowl Pool

## Branches

- Commit and push all work to the `dev` branch. Never commit or push directly to `main`.
- If `dev` doesn't exist, create it from `main`.
- Merge `dev` into `main` only when Pete says "publish".

The repo also has a folder named `dev/`, so use `git switch dev` to change branches, and `refs/heads/dev` where git calls `dev` ambiguous.

Merging to `main` does not update the live site: Netlify is not connected to GitHub. The live site changes only with the deploy command in `README.md`.
