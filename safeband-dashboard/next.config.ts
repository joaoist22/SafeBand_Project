import type { NextConfig } from 'next';
 
const nextConfig: NextConfig = {
  // Permite importar CSS do leaflet
  transpilePackages: ['leaflet'],
};
 
export default nextConfig;
 
