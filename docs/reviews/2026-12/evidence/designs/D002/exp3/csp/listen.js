window.violations = []
document.addEventListener('securitypolicyviolation', (e) => window.violations.push({ directive: e.violatedDirective, blocked: e.blockedURI, file: (e.sourceFile || '').replace(/.*\//, ''), line: e.lineNumber }))
