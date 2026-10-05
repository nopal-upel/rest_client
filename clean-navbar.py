#!/usr/bin/env python3
import re

with open('src/components/Navbar.jsx', 'r') as f:
    content = f.read()

# Remove line comments but preserve URLs
# First, protect URLs by replacing them with placeholders
url_placeholders = {}
url_pattern = r'(https?://[^\s"\'`]+)'
urls = re.findall(url_pattern, content)
for i, url in enumerate(urls):
    placeholder = f"__URL_{i}__"
    url_placeholders[placeholder] = url
    content = content.replace(url, placeholder)

# Also protect template literals with URLs
template_url_pattern = r'(`[^`]*https?://[^`]*`)'
template_urls = re.findall(template_url_pattern, content)
for i, url in enumerate(template_urls):
    placeholder = f"__TEMPLATE_URL_{i}__"
    url_placeholders[placeholder] = url
    content = content.replace(url, placeholder)

# Remove line comments
content = re.sub(r'//.*$', '', content, flags=re.MULTILINE)

# Remove block comments
content = re.sub(r'/\*.*?\*/', '', content, flags=re.DOTALL)

# Restore URLs
for placeholder, url in url_placeholders.items():
    content = content.replace(placeholder, url)

# Remove empty lines that were only comments
content = re.sub(r'\n\s*\n\s*\n', '\n\n', content)

with open('src/components/Navbar.jsx', 'w') as f:
    f.write(content)

print('Done')