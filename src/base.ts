/**
 * Where this app is mounted: `/post` on `hanzo.app/post`, or `/` on `post.hanzo.ai`.
 * `hanzo build --web --base /post` writes `/post/assets/...` URLs alongside
 * `dist/post/assets/...` so both apex `/` and `/post/` share the exact same
 * static S3 bundle while React Router and IAM callbacks match the active path.
 */
export function basePath(pathname = typeof window !== 'undefined' ? window.location.pathname : '/post'): string {
  return pathname === '/post' || pathname.startsWith('/post/') ? '/post' : ''
}

export const BASE = basePath()
