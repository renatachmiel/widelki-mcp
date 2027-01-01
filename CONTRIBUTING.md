# Contributing

For a data correction, give the tool name, a hypothetical input, the result you expected, and a link to the official table or provision. Include the survey period or rate year: an October 2024 observation and an indexed estimate are different numbers. For a connection or protocol problem, include the client version, steps, and HTTP or JSON-RPC status.

Use the [issue chooser](https://github.com/renatachmiel/widelki-mcp/issues/new/choose) for data errors, technical bugs or ideas. Never include a real payslip, personal details, credentials or private logs. Report security issues as described in [SECURITY.md](SECURITY.md).

## Which repository owns the fix?

- **MCP protocol, tool behavior and documentation:** open a pull request here. The Worker source lives in `mcp/`.
- **Shared calculations or data:** open a data issue here with the evidence. Maintainers correct the website's source. An automated PR exports the exact approved calculation modules, source metadata and aggregate datasets to this repository. Do not edit the exported files here or copy replacements by hand.

## Testing a change

From the root of a clean checkout, using the Node.js version declared in `package.json`:

```sh
npm ci
npm test
npm run build
npm run catalog
npm run smoke
```

The smoke command above checks the hosted server. To exercise your changes locally, run `npx wrangler dev --config mcp/wrangler.jsonc`, then `npm run smoke -- http://localhost:8787/mcp` in another terminal. No deployment is needed.

Keep the change focused. For a tool fix, include a test that would have failed before it. If the result shape or setup steps change, update both READMEs. For changes users will notice, add a short note to the unreleased section of [CHANGELOG.md](CHANGELOG.md).

Changes to code use [MIT](LICENSE); changes to project data use [CC BY 4.0](LICENSE-DATA), subject to upstream rights. Only submit material you have the right to contribute. The [Code of Conduct](CODE_OF_CONDUCT.md) applies to all contributions.
