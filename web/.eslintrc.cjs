module.exports = {
    root: true,
    parser: "@typescript-eslint/parser",
    parserOptions: { ecmaVersion: "latest", sourceType: "module", ecmaFeatures: { jsx: true } },
    plugins: ["@typescript-eslint", "react-hooks"],
    extends: ["eslint:recommended", "plugin:@typescript-eslint/recommended"],
    env: { browser: true, es2022: true, node: true },
    settings: { react: { version: "detect" } },
    rules: {
        "@typescript-eslint/no-explicit-any": "off",
        "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
        "react-hooks/rules-of-hooks": "error",
        "react-hooks/exhaustive-deps": "warn",
    },
    ignorePatterns: ["dist", "coverage", "playwright-report", "test-results"],
};
