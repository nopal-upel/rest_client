const fs = require('fs');
const path = require('path');

function removeComments(code) {
  let result = '';
  let i = 0;
  const len = code.length;

  while (i < len) {
    // Check for string literals
    if (code[i] === '"' || code[i] === "'") {
      const quote = code[i];
      result += code[i];
      i++;
      while (i < len && code[i] !== quote) {
        if (code[i] === '\\') {
          result += code[i];
          i++;
          if (i < len) {
            result += code[i];
            i++;
          }
        } else {
          result += code[i];
          i++;
        }
      }
      if (i < len) {
        result += code[i];
        i++;
      }
      continue;
    }

    // Check for template literals
    if (code[i] === '`') {
      result += code[i];
      i++;
      while (i < len && code[i] !== '`') {
        if (code[i] === '\\') {
          result += code[i];
          i++;
          if (i < len) {
            result += code[i];
            i++;
          }
        } else if (code[i] === '$' && code[i + 1] === '{') {
          result += code[i];
          i++;
          result += code[i];
          i++;
          // Handle nested template literals in expressions
          let depth = 1;
          while (i < len && depth > 0) {
            if (code[i] === '`') {
              // Nested template literal - skip it
              result += code[i];
              i++;
              let nestedDepth = 1;
              while (i < len && nestedDepth > 0) {
                if (code[i] === '\\') {
                  result += code[i];
                  i++;
                  if (i < len) {
                    result += code[i];
                    i++;
                  }
                } else if (code[i] === '`') {
                  nestedDepth--;
                  result += code[i];
                  i++;
                } else {
                  result += code[i];
                  i++;
                }
              }
            } else if (code[i] === '"' || code[i] === "'") {
              const q = code[i];
              result += code[i];
              i++;
              while (i < len && code[i] !== q) {
                if (code[i] === '\\') {
                  result += code[i];
                  i++;
                  if (i < len) {
                    result += code[i];
                    i++;
                  }
                } else {
                  result += code[i];
                  i++;
                }
              }
              if (i < len) {
                result += code[i];
                i++;
              }
            } else if (code[i] === '/' && code[i + 1] === '/') {
              // Skip line comment inside template expression
              i += 2;
              while (i < len && code[i] !== '\n') {
                i++;
              }
            } else if (code[i] === '/' && code[i + 1] === '*') {
              // Skip block comment inside template expression
              i += 2;
              while (i < len && !(code[i] === '*' && code[i + 1] === '/')) {
                i++;
              }
              i += 2;
            } else {
              result += code[i];
              i++;
            }
          }
          continue;
        } else {
          result += code[i];
          i++;
        }
      }
      if (i < len) {
        result += code[i];
        i++;
      }
      continue;
    }

    // Check for line comment
    if (code[i] === '/' && code[i + 1] === '/') {
      i += 2;
      while (i < len && code[i] !== '\n') {
        i++;
      }
      // Remove trailing whitespace before newline
      result = result.replace(/\s+$/, '');
      continue;
    }

    // Check for block comment
    if (code[i] === '/' && code[i + 1] === '*') {
      i += 2;
      while (i < len && !(code[i] === '*' && code[i + 1] === '/')) {
        i++;
      }
      i += 2;
      // Remove trailing whitespace and newlines after block comment
      result = result.replace(/\s+$/, '');
      continue;
    }

    // Check for regex literal (simplified detection)
    if (code[i] === '/' && i > 0) {
      const prev = code[i - 1].trim();
      if (prev === '' || prev === '(' || prev === '[' || prev === ',' || prev === '=' || prev === '!' || prev === '&' || prev === '|' || prev === ':' || prev === '?' || prev === '{' || prev === '}' || prev === ';' || prev === 'return' || prev === 'typeof' || prev === 'instanceof' || prev === 'new' || prev === 'in') {
        // Likely a regex
        result += code[i];
        i++;
        while (i < len && code[i] !== '/') {
          if (code[i] === '\\') {
            result += code[i];
            i++;
            if (i < len) {
              result += code[i];
              i++;
            }
          } else {
            result += code[i];
            i++;
          }
        }
        if (i < len) {
          result += code[i];
          i++;
          // Skip regex flags
          while (i < len && /[a-z]/.test(code[i])) {
            result += code[i];
            i++;
          }
        }
        continue;
      }
    }

    // Regular character
    result += code[i];
    i++;
  }

  return result;
}

function processFile(filePath) {
  try {
    let code = fs.readFileSync(filePath, 'utf8');
    const cleaned = removeComments(code);
    if (code !== cleaned) {
      fs.writeFileSync(filePath, cleaned, 'utf8');
      return true;
    }
    return false;
  } catch (err) {
    console.error(`Error processing ${filePath}:`, err.message);
    return false;
  }
}

function walkDir(dir, extensions) {
  const files = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules' && entry.name !== 'dist') {
        files.push(...walkDir(fullPath, extensions));
      }
    } else if (extensions.some(ext => entry.name.endsWith(ext))) {
      files.push(fullPath);
    }
  }
  return files;
}

const srcDir = path.join(__dirname, 'src');
const files = walkDir(srcDir, ['.js', '.jsx']);

let processed = 0;
let changed = 0;

for (const file of files) {
  const wasChanged = processFile(file);
  processed++;
  if (wasChanged) changed++;
  if (wasChanged) {
    console.log(`Cleaned: ${path.relative(__dirname, file)}`);
  }
}

console.log(`\nDone! Processed ${processed} files, ${changed} files had comments removed.`);