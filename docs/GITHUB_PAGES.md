# GitHub Pages Configuration

This project is configured for automatic deployment to GitHub Pages using GitHub Actions.

## Setup Instructions

1. **Enable GitHub Pages** in your repository settings:
   - Go to Settings → Pages
   - Source: "GitHub Actions"
   - Save

2. **Push to main branch**:
   - The workflow will automatically build and deploy
   - Your site will be available at: `https://yourusername.github.io/repository-name/`

## Configuration

If your repository name is not `training-state-visualizer`, update the following:

### Option 1: Environment Variable (Recommended)
Create `.env.production`:
```env
VITE_BASE_URL=/your-repository-name/
```

### Option 2: Update vite.config.ts
Change the base path in `vite.config.ts`:
```typescript
base: '/your-repository-name/',
```

## Troubleshooting

- **404 errors**: Check that the base path matches your repository name
- **Build failures**: Ensure all dependencies are in `package.json`
- **Missing assets**: Check that files are not excluded in `.gitignore`

## Custom Domain

To use a custom domain:
1. Add `CNAME` file to the `public/` directory with your domain
2. Configure DNS settings as instructed by GitHub Pages
3. Enable "Enforce HTTPS" in repository settings
