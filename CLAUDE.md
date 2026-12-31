# Foth Super Bowl Pool

## Branches and publishing

- Commit and push all work to the `dev` branch. Never commit or push directly to `main`.
- If `dev` doesn't exist, create it from `main`.
- Only when Pete says "publish": merge `dev` into `main` and push `main`. Switch back to `dev` afterward.
- Never run `netlify-cli deploy`. The site is linked to GitHub, and Netlify builds and updates the live site by itself when `main` is pushed.

The repo also has a folder named `dev/`, so use `git switch dev` to change branches, and `refs/heads/dev` where git calls `dev` ambiguous.
