#!/usr/bin/env node

const { Command } = require('commander');
const Orchestrator = require('./src/core/Orchestrator');
const chalk = require('chalk');
const fs = require('fs-extra');
const path = require('path');
require('dotenv').config();

const program = new Command();

program
  .name('pci-audit')
  .description('PCI Payment Page Discovery & Audit Agent')
  .version('1.0.0');

program
    .command('scan')
    .description('Scan a target URL for PCI payment pages')
    .argument('<url>', 'Target URL to scan')
    .option('-e, --exclude <path>', 'Path to exclusion list (JSON)')
    .action(async (url, options) => {
        console.log(chalk.bold.green(`
============================================================
  PCI Payment Page Discovery & Audit Agent
============================================================
        `));

        if (!process.env.GEMINI_API_KEY) {
            console.warn(chalk.yellow('⚠️  GEMINI_API_KEY not found in .env. LLM analysis will be skipped.'));
        }

        const config = {
            targetUrl: url,
            exclusionList: options.exclude ? await fs.readJson(options.exclude) : []
        };

        const orchestrator = new Orchestrator(config);
        await orchestrator.run();
    });

program.parse();
