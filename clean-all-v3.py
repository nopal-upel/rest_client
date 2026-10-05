#!/usr/bin/env python3
import re
import os

def clean_file(filepath):
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()
    
    # Protect regex literals, URLs, template literals with URLs, data URIs
    placeholders = {}
    
    # Protect regex literals - only those that look like actual regex patterns
    # Match /.../ with optional flags, but not data URIs or URLs
    regex_pattern = r'(/(?:[^/\\]|\\.)*/[a-z]*)'
    regexes = re.findall(regex_pattern, content)
    for i, regex in enumerate(regexes):
        # Skip if it looks like a URL or data URI
        if '://' in regex or regex.startswith('data:'):
            continue
        placeholder = f"__REGEX_{i}__"
        placeholders[placeholder] = regex
        content = content.replace(regex, placeholder)
    
    # Protect template literals containing URLs
    template_url_pattern = r'(`[^`]*https?://[^`]*`)'
    template_urls = re.findall(template_url_pattern, content)
    for i, url in enumerate(template_urls):
        placeholder = f"__TEMPLATE_URL_{i}__"
        placeholders[placeholder] = url
        content = content.replace(url, placeholder)
    
    # Protect standalone URLs
    url_pattern = r'(https?://[^\s"\'`]+)'
    urls = re.findall(url_pattern, content)
    for i, url in enumerate(urls):
        placeholder = f"__URL_{i}__"
        placeholders[placeholder] = url
        content = content.replace(url, placeholder)
    
    # Protect data URIs
    data_uri_pattern = r'(data:[^\s"\'`]+)'
    data_uris = re.findall(data_uri_pattern, content)
    for i, uri in enumerate(data_uris):
        placeholder = f"__DATA_URI_{i}__"
        placeholders[placeholder] = uri
        content = content.replace(uri, placeholder)
    
    # Remove line comments
    content = re.sub(r'//.*$', '', content, flags=re.MULTILINE)
    
    # Remove block comments
    content = re.sub(r'/\*.*?\*/', '', content, flags=re.DOTALL)
    
    # Restore URLs
    for placeholder, url in placeholders.items():
        content = content.replace(placeholder, url)
    
    # Remove empty lines that were only comments
    content = re.sub(r'\n\s*\n\s*\n', '\n\n', content)
    
    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)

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

for filepath in files:
    clean_file(filepath)
    print(f"Cleaned: {filepath}")

print(f"\nDone! Processed {len(files)} files.")