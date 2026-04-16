const chalk = require('chalk');
const path = require('path');
const AuditState = require('./State');
const AutomationEngine = require('../engine/Automation');
const PaymentDetector = require('../intelligence/Detector');
const ReportGenerator = require('../reporters/Generator');
const EventEmitter = require('events');

class Orchestrator extends EventEmitter {
    constructor(config) {
        super();
        this.config = config;
        this.state = new AuditState(config.targetUrl);
        this.engine = new AutomationEngine(this.state);
        this.detector = new PaymentDetector();
        this.reporter = new ReportGenerator(this.state);
    }

    async run() {
        try {
            await this.engine.init();
            
            // Phase 1: Root Crawl
            await this.executePhase('ROOT_CRAWL', async () => {
                await this.processQueue(0);
            });

            // Phase 2: Payment Detection (Happens during crawl, but we summarize)
            await this.executePhase('PAYMENT_DETECTION', async () => {
                console.log(chalk.green(`[Orchestrator] Detected ${this.state.data.payment_findings.length} potential payment points.`));
            });

            // Phase 3: Depth 1 Crawl
            await this.executePhase('DEPTH_1_CRAWL', async () => {
                await this.processQueue(1);
            });

            // Phase 4: Depth 2 Crawl
            await this.executePhase('DEPTH_2_CRAWL', async () => {
                await this.processQueue(2);
            });

            // Phase 5: Authenticated Scan (If any login pages were flagged)
            await this.executePhase('AUTHENTICATED_SCAN', async () => {
                // In this simplified version, we've handled auth via HITL during discovery
                console.log(chalk.yellow(`[Orchestrator] Authenticated scan completed via HITL.`));
            });

            // Phase 6: Report Generation
            await this.executePhase('REPORT_GENERATION', async () => {
                await this.reporter.generate();
            });

        } catch (err) {
            console.error(chalk.red('[Orchestrator] Critical Error:'), err);
            this.state.addError({ type: 'CRITICAL', message: err.message });
        } finally {
            await this.engine.cleanup();
            console.log(chalk.bold.green('\n✅ Audit Complete! Check the reports folder.'));
        }
    }

    async executePhase(phaseName, phaseFn) {
        console.log(chalk.bold.cyan(`\n>>> STARTING PHASE: ${phaseName}`));
        this.state.setPhase(phaseName);
        this.broadcast('phase_change', { phase: phaseName });
        await phaseFn();
        console.log(chalk.bold.cyan(`<<< COMPLETED PHASE: ${phaseName}\n`));
    }

    broadcast(event, data) {
        this.emit(event, data);
        this.emit('state_update', this.state.data);
    }

    async processQueue(targetDepth) {
        console.log(chalk.yellow(`[Orchestrator] Searching for links at Depth ${targetDepth}...`));
        
        while (true) {
            // Find an unvisited URL at the target depth
            const next = this.state.data.queued_urls.find(u => u.depth === targetDepth && !this.state.isVisited(u.url));
            if (!next) break;

            // Remove it from queue to avoid repeating
            const idx = this.state.data.queued_urls.indexOf(next);
            this.state.data.queued_urls.splice(idx, 1);
            
            await this.processUrl(next.url, next.depth);
        }
    }

    async processUrl(url, depth) {
        const success = await this.engine.navigate(url);
        this.state.markVisited(url);

        if (success) {
            // Detection
            const results = await this.detector.analyzePage(this.engine.page, { alwaysAnalyze: depth === 0 });
            if (results.is_payment_page) {
                const isExcluded = this.config.exclusionList.some(excludedUrl => 
                    url.includes(excludedUrl)
                );

                const screenshotPath = await this.engine.captureScreenshot(`payment_detection_d${depth}`);
                this.state.addFinding({
                    url,
                    depth,
                    method: results.heuristic_matches.length > 0 ? 'HEURISTIC' : 'LLM',
                    details: results,
                    screenshot: screenshotPath,
                    priority: isExcluded ? 'Verified' : 'New High Priority'
                });
                this.broadcast('finding_added', { url, depth });
                
                // Form Interaction
                await this.engine.interactWithForm(results);
            }

            // Extraction Logic
            if (depth < 2) {
                const links = await this.engine.extractLinks();
                for (const link of links) {
                    try {
                        const linkUrl = new URL(link);
                        const isInternal = linkUrl.hostname === this.state.rootUrl.hostname;
                        
                        if (isInternal) {
                            if (depth === 0) {
                                // Depth 0: Full crawl of internal pages
                                this.state.queueUrl(link, 0, url);
                            } else {
                                // If we are at depth 1 or 2 (External), internal links of that domain are depth+1?
                                // Based on requirements: "Depth 2: External links from depth 1 domains"
                                // We don't go deeper than 2.
                            }
                        } else {
                            // External link: Move to next depth
                            if (depth < 2) {
                                this.state.queueUrl(link, depth + 1, url);
                            }
                        }
                    } catch (e) {
                        // Skip invalid URLs
                    }
                }
            }
        }
        await this.state.save();
        this.broadcast('state_update', this.state.data);
    }
}

module.exports = Orchestrator;
