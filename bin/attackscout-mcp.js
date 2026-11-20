#!/usr/bin/env node
import { main } from "../src/cli.js";

const { code } = await main({ argv: process.argv.slice(2), env: process.env });
if (code !== 0) process.exit(code);
