const fs = require('fs-extra');
const path = require('path');
const ejs = require('ejs');

class ReportGenerator {
    constructor(state) {
        this.state = state;
        this.reportPath = path.join(process.cwd(), 'reports');
    }

    async generate() {
        await fs.ensureDir(this.reportPath);
        
        const template = `
        <!DOCTYPE html>
        <html>
        <head>
            <title>PCI Payment Page Audit Report</title>
            <style>
                body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; max-width: 1200px; margin: 0 auto; padding: 20px; background: #f4f7f6; }
                h1, h2, h3 { color: #2c3e50; border-bottom: 2px solid #3498db; padding-bottom: 10px; }
                .summary-card { background: #fff; padding: 20px; border-radius: 8px; box-shadow: 0 2px 5px rgba(0,0,0,0.1); margin-bottom: 20px; display: flex; justify-content: space-around; }
                .stat { text-align: center; }
                .stat-value { font-size: 2.5em; font-weight: bold; color: #e74c3c; }
                .stat-label { color: #7f8c8d; text-transform: uppercase; font-size: 0.9em; }
                table { width: 100%; border-collapse: collapse; margin-top: 20px; background: #fff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 5px rgba(0,0,0,0.1); }
                th, td { padding: 12px 15px; text-align: left; border-bottom: 1px solid #eee; }
                th { background-color: #3498db; color: white; }
                tr:hover { background-color: #f9f9f9; }
                .screenshot-thumbnail { width: 200px; border-radius: 4px; cursor: pointer; border: 1px solid #ddd; }
                .badge { padding: 4px 8px; border-radius: 4px; font-size: 0.8em; font-weight: bold; }
                .badge-heuristic { background: #e67e22; color: white; }
                .badge-llm { background: #9b59b6; color: white; }
                .depth-0 { color: #27ae60; font-weight: bold; }
                .depth-1 { color: #f39c12; font-weight: bold; }
                .depth-2 { color: #e74c3c; font-weight: bold; }
                .error-log { font-family: monospace; background: #2c3e50; color: #ecf0f1; padding: 10px; border-radius: 4px; overflow-x: auto; }
            </style>
        </head>
        <body>
            <header>
                <h1>PCI Payment Page Discovery & Audit Report</h1>
                <p>Target: <strong><%= rootUrl %></strong></p>
                <p>Generated: <%= new Date().toLocaleString() %></p>
            </header>

            <div class="summary-card">
                <div class="stat">
                    <div class="stat-value"><%= findings.length %></div>
                    <div class="stat-label">Payment Pages Found</div>
                </div>
                <div class="stat">
                    <div class="stat-value"><%= visitedCount %></div>
                    <div class="stat-label">Pages Scanned</div>
                </div>
                <div class="stat">
                    <div class="stat-value"><%= errors.filter(e => e.type === 'OUT_OF_SCOPE').length %></div>
                    <div class="stat-label">Out of Scope Links</div>
                </div>
            </div>

            <h2>🔍 Payment Findings</h2>
            <table>
                <thead>
                    <tr>
                        <th>URL</th>
                        <th>Depth</th>
                        <th>Detection</th>
                        <th>Screenshot</th>
                    </tr>
                </thead>
                <tbody>
                    <% findings.forEach(f => { %>
                        <tr>
                            <td><a href="<%= f.url %>" target="_blank"><%= f.url %></a></td>
                            <td class="depth-<%= f.depth %>">D-<%= f.depth %></td>
                            <td><span class="badge badge-<%= f.method.toLowerCase() %>"><%= f.method %></span></td>
                            <td>
                                <% if (f.screenshot) { %>
                                    <img src="../screenshots/<%= path.basename(f.screenshot) %>" class="screenshot-thumbnail" />
                                <% } else { %>
                                    No Screenshot
                                <% } %>
                            </td>
                        </tr>
                    <% }) %>
                </tbody>
            </table>

            <h2>🚧 Out of Scope Links (Depth 3+)</h2>
            <div class="error-log">
                <% errors.filter(e => e.type === 'OUT_OF_SCOPE').slice(0, 20).forEach(e => { %>
                    <div>[D3+] <%= e.url %></div>
                <% }) %>
                <% if(errors.filter(e => e.type === 'OUT_OF_SCOPE').length > 20) { %>
                    <div>... and <%= errors.filter(e => e.type === 'OUT_OF_SCOPE').length - 20 %> more</div>
                <% } %>
            </div>

            <h2>❌ Errors and Navigation Issues</h2>
            <table>
                <thead>
                    <tr>
                        <th>Type</th>
                        <th>URL</th>
                        <th>Message</th>
                    </tr>
                </thead>
                <tbody>
                    <% errors.filter(e => e.type !== 'OUT_OF_SCOPE').forEach(e => { %>
                        <tr>
                            <td><%= e.type %></td>
                            <td><%= e.url %></td>
                            <td><%= e.message %></td>
                        </tr>
                    <% }) %>
                </tbody>
            </table>

            <h2>📜 Full Audit Action Log</h2>
            <div class="error-log" style="max-height: 400px; overflow-y: auto;">
                <% auditLogs.reverse().forEach(log => { %>
                    <div style="border-bottom: 1px solid #444; padding: 5px 0;">
                        <span style="color: #3498db;">[<%= log.timestamp %>]</span> 
                        <span style="color: #e67e22; font-weight: bold;"><%= log.action %></span> 
                        | URL: <%= log.url %> 
                        | Result: <span style="color: #2ecc71;"><%= log.result %></span>
                    </div>
                <% }) %>
            </div>

            <footer>
                <p style="text-align: center; margin-top: 50px; color: #7f8c8d;">&copy; 2026 PCI Audit Agent - Production Grade Security Discovery</p>
            </footer>
        </body>
        </html>
        `;

        const data = {
            rootUrl: this.state.rootUrl.href,
            findings: this.state.data.payment_findings,
            visitedCount: this.state.data.visited_urls.size,
            errors: this.state.data.errors,
            auditLogs: this.state.data.audit_logs || [],
            path: path
        };

        const html = ejs.render(template, data);
        await fs.writeFile(path.join(this.reportPath, 'audit_report.html'), html);
        console.log(`[Reporter] Report generated at ${path.join(this.reportPath, 'audit_report.html')}`);
    }
}

module.exports = ReportGenerator;
