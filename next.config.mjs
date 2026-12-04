/** @type {import('next').NextConfig} */
const nextConfig = {
  // The v0 scaffold shipped `typescript: { ignoreBuildErrors: true }`, which
  // meant `next build` skipped type validation entirely and type errors went
  // to production silently. Removed deliberately: the build should fail when
  // the types are wrong.
};

export default nextConfig;
