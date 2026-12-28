export default [
  {
    files: ["*.js", "domain/*.js", "services/*.mjs", "tests/sync.test.mjs"],
    rules: {
      "no-dupe-keys": "error",
      "no-unreachable": "error",
      "no-duplicate-case": "error",
      "no-unsafe-finally": "error",
      "no-func-assign": "error",
      "no-async-promise-executor": "error",
    },
  },
];
