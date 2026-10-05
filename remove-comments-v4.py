#!/usr/bin/env python3
import os

def remove_comments(content):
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
        
        # Check for regex (simplified - only when it looks like a regex)
        if content[i] == '/' and i > 0:
            # Look back for context
            j = i - 1
            while j >= 0 and content[j] in ' \t\n\r':
                j -= 1
            if j >= 0:
                prev_char = content[j]
                # Check if previous token suggests regex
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
        
        result.append(content[i])
        i += 1
    
    return ''.join(result)

def process_file(filepath):
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            content = f.read()
        
        cleaned = remove_comments(content)
        
        if content != cleaned:
            with open(filepath, 'w', encoding='utf-8') as f:
                f.write(cleaned)
            return True
        return False
    except Exception as e:
        print(f"Error processing {filepath}: {e}")
        return False

def walk_dir(directory, extensions):
    files = []
    for entry in os.scandir(directory):
        if entry.is_dir() and entry.name not in ('node_modules', 'dist', '.git'):
            files.extend(walk_dir(entry.path, extensions))
        elif entry.is_file() and any(entry.name.endswith(ext) for ext in extensions):
            files.append(entry.path)
    return files

src_dir = 'src'
files = walk_dir(src_dir, ['.js', '.jsx'])

processed = 0
changed = 0

for filepath in files:
    was_changed = process_file(filepath)
    processed += 1
    if was_changed:
        changed += 1
        print(f"Cleaned: {filepath}")

print(f"\nDone! Processed {processed} files, {changed} files had comments removed.")