const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs-extra');
const chalk = require('chalk');
const inquirer = require('inquirer');

class AutomationEngine {
    constructor(state) {
        this.state = state;
        this.browser = null;
        this.context = null;
        this.page = null;
    }

    async init() {
        this.browser = await chromium.launch({ 
            headless: false, // Set to false to allow HITL (Human In The Loop)
            args: ['--no-sandbox', '--disable-setuid-sandbox']
        });
        this.context = await this.browser.newContext({
            viewport: { width: 1280, height: 720 }
        });
        this.page = await this.context.newPage();
    }

    async cleanup() {
        if (this.browser) await this.browser.close();
    }

    async navigate(url) {
        console.log(chalk.blue(`[Engine] Navigating to: ${url}`));
        try {
            await this.page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
            await this.handleSecurityGates();
            await this.wait(2000, 5000); // Throttling as requested
            await this.state.addLog('NAVIGATE', url, 'SUCCESS');
            return true;
        } catch (err) {
            console.error(chalk.red(`[Engine] Navigation failed: ${url}`), err.message);
            await this.state.addLog('NAVIGATE', url, `FAILED: ${err.message}`);
            this.state.addError({ url, message: err.message, type: 'NAVIGATION_ERROR' });
            return false;
        }
    }

    async handleSecurityGates() {
        // Detect CAPTCHA
        const captchaDetected = await this.page.evaluate(() => {
            const text = document.body.innerText.toLowerCase();
            return text.includes('captcha') || 
                   !!document.querySelector('iframe[src*="captcha"]') ||
                   !!document.querySelector('.g-recaptcha');
        });

        if (captchaDetected) {
            console.log(chalk.yellow(`\n⚠️  [HITL] CAPTCHA Detected at ${this.page.url()}`));
            await this.state.addLog('HITL_DETECTED', this.page.url(), 'CAPTCHA');
            await this.pauseForHuman("Solve CAPTCHA in browser and press enter to resume...");
            await this.state.addLog('HITL_RESOLVED', this.page.url(), 'CAPTCHA');
        }

        // Detect Login
        const loginDetected = await this.page.evaluate(() => {
            const text = document.body.innerText.toLowerCase();
            const hasPasswordField = !!document.querySelector('input[type="password"]');
            return (text.includes('login') || text.includes('sign in')) && hasPasswordField;
        });

        if (loginDetected) {
            console.log(chalk.yellow(`\n⚠️  [HITL] Authentication Required at ${this.page.url()}`));
            await this.state.addLog('HITL_DETECTED', this.page.url(), 'AUTH');
            await this.pauseForHuman("Please login manually in the opened browser and press enter to resume...");
            await this.state.addLog('HITL_RESOLVED', this.page.url(), 'AUTH');
        }
    }

    async pauseForHuman(message) {
        const { resume } = await inquirer.prompt([{
            type: 'input',
            name: 'resume',
            message: message
        }]);
        console.log(chalk.green(`[Engine] Resuming audit...`));
    }

    async captureScreenshot(name) {
        const filename = `${Date.now()}_${name.replace(/[^a-z0-9]/gi, '_')}.png`;
        const filepath = path.join(process.cwd(), 'screenshots', filename);
        await this.page.screenshot({ path: filepath, fullPage: true });
        this.state.data.screenshots.push({
            name,
            timestamp: new Date().toISOString(),
            url: this.page.url(),
            path: filepath
        });
        return filepath;
    }

    async extractLinks() {
        return await this.page.evaluate(() => {
            return Array.from(document.querySelectorAll('a'))
                .map(a => a.href)
                .filter(href => href.startsWith('http'));
        });
    }

    async wait(min, max) {
        const ms = Math.floor(Math.random() * (max - min + 1) + min);
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    async interactWithForm(detectorResults) {
        if (!detectorResults.is_payment_page) return;

        console.log(chalk.magenta(`[Engine] Attempting intelligent form interaction...`));
        await this.state.addLog('PAYMENT_INTERACTION_START', this.page.url(), 'Analyzing form for auditor data injection');
        
        // Use Auditor data as requested
        const auditorData = {
            name: 'Auditor Test',
            email: 'auditor@test.com',
            phone: '9999999999'
        };

        // This is a simplified interaction
        try {
            await this.captureScreenshot('before_interaction');
            await this.state.addLog('PAYMENT_INTERACTION_SAFE_STOP', this.page.url(), 'Interaction stopped before transaction submission (Safety Rule 6)');
        } catch (err) {
            await this.state.addLog('PAYMENT_INTERACTION_ERROR', this.page.url(), err.message);
        }
    }
}

module.exports = AutomationEngine;
