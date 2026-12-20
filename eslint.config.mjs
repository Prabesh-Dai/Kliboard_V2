import nextConfig from "eslint-config-next";

const eslintConfig = [{ ignores: ["extension/dist/**", "extension/src/generated/**"] }, ...nextConfig];

export default eslintConfig;
