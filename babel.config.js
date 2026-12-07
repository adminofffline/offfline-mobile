const fs = require('fs');
const path = require('path');

function loadDotEnv() {
  const envPath = path.join(__dirname, '.env');
  const values = {};
  if (!fs.existsSync(envPath)) return values;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    values[key] = val;
  }
  return values;
}

function inlineExpoPublicEnv({ types: t }) {
  const dotEnv = loadDotEnv();
  return {
    visitor: {
      MemberExpression(memberPath) {
        if (memberPath.node.computed) return;
        if (memberPath.parentPath.isAssignmentExpression({ left: memberPath.node })) return;
        const obj = memberPath.get('object');
        if (!obj.matchesPattern('process.env')) return;
        const key = memberPath.node.property && memberPath.node.property.name;
        if (!key || !key.startsWith('EXPO_PUBLIC_')) return;
        const val = process.env[key] ?? dotEnv[key];
        if (typeof val === 'string') {
          memberPath.replaceWith(t.stringLiteral(val));
        }
      },
    },
  };
}

module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [inlineExpoPublicEnv],
};
