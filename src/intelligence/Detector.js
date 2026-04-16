const { GoogleGenerativeAI } = require("@google/generative-ai");
require('dotenv').config();

class PaymentDetector {
    constructor() {
        this.genAI = null;
        if (process.env.GEMINI_API_KEY) {
            this.genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        }
    }

    async analyzePage(page, context) {
        const results = {
            heuristic_matches: [],
            llm_analysis: null,
            is_payment_page: false,
            confidence: 0
        };

        // 1. Heuristic Detection
        const heuristics = await page.evaluate(() => {
            const findings = [];
            
            // Search for Credit Card keywords in labels and placeholders
            const ccKeywords = [/card number/i, /cvv/i, /cvc/i, /expiry/i, /expiration/i, /credit card/i, /debit card/i];
            const inputs = Array.from(document.querySelectorAll('input, select, textarea'));
            
            inputs.forEach(input => {
                const text = (input.placeholder + input.name + input.id + input.ariaLabel).toLowerCase();
                if (ccKeywords.some(regex => regex.test(text))) {
                    findings.push({ type: 'Field Match', value: text, element: input.tagName });
                }
            });

            // Search for Gateways
            const gatewayKeywords = ['stripe', 'paypal', 'razorpay', 'braintree', 'square', 'adyen', 'checkout.js'];
            const scripts = Array.from(document.querySelectorAll('script')).map(s => s.src.toLowerCase());
            gatewayKeywords.forEach(kw => {
                if (scripts.some(src => src.includes(kw))) {
                    findings.push({ type: 'Gateway Match', value: kw });
                }
            });

            // Search for Iframes (potential hosted fields)
            const iframes = Array.from(document.querySelectorAll('iframe'));
            iframes.forEach(iframe => {
                if (gatewayKeywords.some(kw => iframe.src.toLowerCase().includes(kw))) {
                    findings.push({ type: 'Iframe Gateway', value: iframe.src });
                }
            });

            return findings;
        });

        results.heuristic_matches = heuristics;

        // 2. LLM Analysis (if API key provided)
        if (this.genAI && (heuristics.length > 0 || context.alwaysAnalyze)) {
            try {
                const model = this.genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
                const pageText = await page.evaluate(() => document.body.innerText.substring(0, 2000));
                const pageHtml = await page.evaluate(() => {
                    // Get a cleaned version of the DOM structure
                    return document.body.innerHTML.substring(0, 5000).replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
                });

                const prompt = `Analyze the following webpage content for PCI DSS payment data entry points.
                Is this a payment page, checkout page, or does it contain credit card entry fields?
                
                CONTENT:
                ${pageText}
                
                Return JSON format: 
                {
                    "is_payment_page": boolean,
                    "reasoning": string,
                    "confidence": number,
                    "fields_detected": string[]
                }`;

                const result = await model.generateContent(prompt);
                const response = await result.response;
                const text = response.text();
                
                // Extract JSON from text (sometimes encapsulated in code blocks)
                const jsonMatch = text.match(/\{[\s\S]*\}/);
                if (jsonMatch) {
                    results.llm_analysis = JSON.parse(jsonMatch[0]);
                    results.is_payment_page = results.llm_analysis.is_payment_page;
                    results.confidence = results.llm_analysis.confidence;
                }
            } catch (err) {
                console.error("[Intelligence] LLM Analysis failed:", err.message);
            }
        } else if (heuristics.length > 0) {
            results.is_payment_page = true;
            results.confidence = 0.8;
        }

        return results;
    }
}

module.exports = PaymentDetector;
