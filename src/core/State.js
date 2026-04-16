const fs = require('fs-extra');
const path = require('path');

class AuditState {
    constructor(rootUrl) {
        this.rootUrl = new URL(rootUrl);
        this.stateFilePath = path.join(process.cwd(), 'audit_state.json');
        
        this.data = {
            current_phase: 'INITIALIZATION',
            visited_urls: new Set(),
            queued_urls: [{ url: rootUrl, depth: 0, parent: null }],
            payment_findings: [],
            audit_logs: [],
            screenshots: [],
            errors: [],
            depth_mapping: {},
            domain_classification: {},
            excluded_urls: [],
            navigation_trail: []
        };

        this.logFilePath = path.join(process.cwd(), 'logs', 'audit_trail.json');
    }

    async addLog(action, url, result, screenshotPath = null) {
        const entry = {
            timestamp: new Date().toISOString(),
            action,
            url,
            result,
            screenshotPath
        };
        this.data.audit_logs.push(entry);
        
        // Append to file-based logging system as requested
        await fs.appendFile(
            path.join(process.cwd(), 'logs', 'audit_actions.log'), 
            `${entry.timestamp} | ${action} | ${url} | ${result}\n`
        );
        
        await this.save();
    }

    async save() {
        const dataToSave = {
            ...this.data,
            visited_urls: Array.from(this.data.visited_urls)
        };
        await fs.writeJson(this.stateFilePath, dataToSave, { spaces: 2 });
    }

    async load() {
        if (await fs.pathExists(this.stateFilePath)) {
            const savedData = await fs.readJson(this.stateFilePath);
            this.data = {
                ...savedData,
                visited_urls: new Set(savedData.visited_urls)
            };
        }
    }

    setPhase(phase) {
        this.data.current_phase = phase;
        console.log(`[MCP] Phase transitioned to: ${phase}`);
        this.save();
    }

    addFinding(finding) {
        this.data.payment_findings.push({
            timestamp: new Date().toISOString(),
            ...finding
        });
        this.save();
    }

    addError(error) {
        this.data.errors.push({
            timestamp: new Date().toISOString(),
            ...error
        });
        this.save();
    }

    markVisited(url) {
        this.data.visited_urls.add(url);
    }

    isVisited(url) {
        return this.data.visited_urls.has(url);
    }

    queueUrl(url, depth, parent) {
        if (!this.isVisited(url) && !this.data.queued_urls.some(q => q.url === url)) {
            this.data.queued_urls.push({ url, depth, parent });
        }
    }

    getNextUrl() {
        return this.data.queued_urls.shift();
    }
}

module.exports = AuditState;
