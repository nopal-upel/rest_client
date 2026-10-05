#!/usr/bin/env python3
"""
Robust comment remover that handles:
- Single-line comments (//)
- Multi-line comments (/* */)
- String literals (single/double quoted)
- Template literals (backticks) with nested ${...} expressions
- Regex literals (/pattern/flags)
- Data URIs
"""

def remove_comments(content):
    result = []
    i = 0
    n = len(content)
    
    while i < n:
        # Single-line comment
        if content[i] == '/' and i + 1 < n and content[i + 1] == '/':
            i += 2
            while i < n and content[i] != '\n':
                i += 1
            continue
        
        # Multi-line comment
        if content[i] == '/' and i + 1 < n and content[i + 1] == '*':
            i += 2
            while i < n - 1 and not (content[i] == '*' and content[i + 1] == '/'):
                i += 1
            i += 2
            continue
        
        # String literal (double quoted)
        if content[i] == '"':
            result.append(content[i])
            i += 1
            while i < n and content[i] != '"':
                if content[i] == '\\' and i + 1 < n:
                    result.append(content[i])
                    i += 1
                    result.append(content[i])
                    i += 1
                else:
                    result.append(content[i])
                    i += 1
            if i < n:
                result.append(content[i])
                i += 1
            continue
        
        # String literal (single quoted)
        if content[i] == "'":
            result.append(content[i])
            i += 1
            while i < n and content[i] != "'":
                if content[i] == '\\' and i + 1 < n:
                    result.append(content[i])
                    i += 1
                    result.append(content[i])
                    i += 1
                else:
                    result.append(content[i])
                    i += 1
            if i < n:
                result.append(content[i])
                i += 1
            continue
        
        # Template literal (backtick)
        if content[i] == '`':
            result.append(content[i])
            i += 1
            while i < n and content[i] != '`':
                if content[i] == '\\' and i + 1 < n:
                    result.append(content[i])
                    i += 1
                    result.append(content[i])
                    i += 1
                elif content[i] == '$' and i + 1 < n and content[i + 1] == '{':
                    result.append(content[i])
                    i += 1
                    result.append(content[i])
                    i += 1
                    depth = 1
                    while i < n and depth > 0:
                        if content[i] == '`':
                            # Nested template literal
                            result.append(content[i])
                            i += 1
                            nested_depth = 1
                            while i < n and nested_depth > 0:
                                if content[i] == '\\' and i + 1 < n:
                                    result.append(content[i])
                                    i += 1
                                    result.append(content[i])
                                    i += 1
                                elif content[i] == '`':
                                    nested_depth -= 1
                                    result.append(content[i])
                                    i += 1
                                elif content[i] in ('"', "'"):
                                    quote = content[i]
                                    result.append(content[i])
                                    i += 1
                                    while i < n and content[i] != quote:
                                        if content[i] == '\\' and i + 1 < n:
                                            result.append(content[i])
                                            i += 1
                                            result.append(content[i])
                                            i += 1
                                        else:
                                            result.append(content[i])
                                            i += 1
                                    if i < n:
                                        result.append(content[i])
                                        i += 1
                                elif content[i] == '$' and i + 1 < n and content[i + 1] == '{':
                                    result.append(content[i])
                                    i += 1
                                    result.append(content[i])
                                    i += 1
                                    nested_depth += 1
                                elif content[i] == '}':
                                    nested_depth -= 1
                                    result.append(content[i])
                                    i += 1
                                elif content[i] == '/' and i + 1 < n:
                                    if content[i + 1] == '/':
                                        i += 2
                                        while i < n and content[i] != '\n':
                                            i += 1
                                    elif content[i + 1] == '*':
                                        i += 2
                                        while i < n and not (content[i] == '*' and content[i + 1] == '/'):
                                            i += 1
                                        i += 2
                                    else:
                                        result.append(content[i])
                                        i += 1
                                else:
                                    result.append(content[i])
                                    i += 1
                        elif content[i] in ('"', "'"):
                            quote = content[i]
                            result.append(content[i])
                            i += 1
                            while i < n and content[i] != quote:
                                if content[i] == '\\' and i + 1 < n:
                                    result.append(content[i])
                                    i += 1
                                    result.append(content[i])
                                    i += 1
                                else:
                                    result.append(content[i])
                                    i += 1
                            if i < n:
                                result.append(content[i])
                                i += 1
                        elif content[i] == '$' and i + 1 < n and content[i + 1] == '{':
                            result.append(content[i])
                            i += 1
                            result.append(content[i])
                            i += 1
                            depth += 1
                        elif content[i] == '}':
                            depth -= 1
                            result.append(content[i])
                            i += 1
                        elif content[i] == '/' and i + 1 < n:
                            if content[i + 1] == '/':
                                i += 2
                                while i < n and content[i] != '\n':
                                    i += 1
                            elif content[i + 1] == '*':
                                i += 2
                                while i < n and not (content[i] == '*' and content[i + 1] == '/'):
                                    i += 1
                                i += 2
                            else:
                                result.append(content[i])
                                i += 1
                        else:
                            result.append(content[i])
                            i += 1
                else:
                    result.append(content[i])
                    i += 1
            if i < n:
                result.append(content[i])
                i += 1
            continue
        
        # Regex literal - only when it looks like a regex (not division)
        if content[i] == '/':
            # Look back to determine if this is a regex or division
            j = i - 1
            while j >= 0 and content[j] in ' \t\n\r':
                j -= 1
            
            is_regex = False
            if j >= 0:
                prev = content[j]
                # Regex can follow: ( [ { , ; : ? ! & | ^ % * / + - < > = ~
                # or after return, throw, yield, case, in, instanceof, typeof, void, delete, new
                if prev in '([{,;:?!&|^%*/+-<>=~':
                    is_regex = True
                else:
                    # Check for keywords
                    k = j
                    while k >= 0 and content[k].isalpha():
                        k -= 1
                    word = content[k+1:j+1]
                    if word in ('return', 'throw', 'yield', 'case', 'in', 'instanceof', 'typeof', 'void', 'delete', 'new'):
                        is_regex = True
            
            if is_regex:
                result.append(content[i])
                i += 1
                while i < n and content[i] != '/':
                    if content[i] == '\\' and i + 1 < n:
                        result.append(content[i])
                        i += 1
                        result.append(content[i])
                        i += 1
                    elif content[i] == '[':
                        result.append(content[i])
                        i += 1
                        while i < n and content[i] != ']':
                            if content[i] == '\\' and i + 1 < n:
                                result.append(content[i])
                                i += 1
                                result.append(content[i])
                                i += 1
                            else:
                                result.append(content[i])
                                i += 1
                        if i < n:
                            result.append(content[i])
                            i += 1
                    else:
                        result.append(content[i])
                        i += 1
                if i < n:
                    result.append(content[i])
                    i += 1
                # regex flags
                while i < n and content[i].isalpha():
                    result.append(content[i])
                    i += 1
                continue
        
        # Regular character
        result.append(content[i])
        i += 1
    
    return ''.join(result)

# Process all 4 complex files
files = [
    'src/api/tmdb.js',
    'src/services/aiSubtitleService.js',
    'src/utils/streamSources.js',
    'src/components/StreamPlayer/useVideoStream.js'
]

for filepath in files:
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()
    
    cleaned = remove_comments(content)
    
    if content != cleaned:
        with open(filepath, 'w', encoding='utf-8') as f:
            f.write(cleaned)
        print(f"Cleaned: {filepath}")
    else:
        print(f"No changes: {filepath}")

print("Done!")