#!/usr/bin/env python3
import re

def remove_comments_preserving_strings(content):
    """
    Remove comments while preserving string literals, template literals, regex, and data URIs.
    """
    result = []
    i = 0
    n = len(content)
    
    while i < n:
        # Check for string literals (single or double quoted)
        if content[i] in ('"', "'"):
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
            continue
        
        # Check for template literals (backtick)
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
        
        # Check for regex literals (simplified - only when it looks like a regex)
        if content[i] == '/' and i > 0:
            # Look back for context to determine if this is a regex
            j = i - 1
            while j >= 0 and content[j] in ' \t\n\r':
                j -= 1
            if j >= 0:
                prev_char = content[j]
                # Check if previous token suggests regex (not division)
                if prev_char in '([{,;:?!&|^%*/+-<>=~':
                    result.append(content[i])
                    i += 1
                    while i < n and content[i] != '/':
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
                        # regex flags
                        while i < n and content[i].isalpha():
                            result.append(content[i])
                            i += 1
                    continue
        
        # Check for line comment
        if content[i] == '/' and i + 1 < n and content[i + 1] == '/':
            i += 2
            while i < n and content[i] != '\n':
                i += 1
            continue
        
        # Check for block comment
        if content[i] == '/' and i + 1 < n and content[i + 1] == '*':
            i += 2
            while i < n - 1 and not (content[i] == '*' and content[i + 1] == '/'):
                i += 1
            i += 2
            continue
        
        result.append(content[i])
        i += 1
    
    return ''.join(result)

# Process tmdb.js
with open('src/api/tmdb.js', 'r', encoding='utf-8') as f:
    content = f.read()

cleaned = remove_comments_preserving_strings(content)

if content != cleaned:
    with open('src/api/tmdb.js', 'w', encoding='utf-8') as f:
        f.write(cleaned)
    print("Cleaned: src/api/tmdb.js")
else:
    print("No changes: src/api/tmdb.js")

print("Done!")