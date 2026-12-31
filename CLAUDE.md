# Foth Super Bowl Pool

## Branches

- Commit and push all work to the `dev` branch. Never commit or push directly to `main`.
- If `dev` doesn't exist, create it from `main`.
- Only when Pete says "publish": merge `dev` into `main`, push `main`, then update the live site from `main` by following "Publishing an update" in `README.md`. Switch back to `dev` afterward.

The repo also has a folder named `dev/`, so use `git switch dev` to change branches, and `refs/heads/dev` where git calls `dev` ambiguous.

Merging to `main` does not update the live site by itself: Netlify is not connected to GitHub. That is why publishing includes the deploy step.
