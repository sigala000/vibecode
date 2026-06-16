import time
import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
from flask import Flask, render_template, jsonify, request

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache
cache = {
    "data": None,
    "last_fetched": 0
}
CACHE_DURATION = 600  # 10 minutes cache duration

def fetch_feed_and_parse():
    try:
        # Fetch with timeout to prevent hanging the server
        response = requests.get(FEED_URL, timeout=10)
        response.raise_for_status()
    except Exception as e:
        print(f"Error fetching feed: {e}")
        return None

    try:
        root = ET.fromstring(response.content)
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        entries = []
        for entry in root.findall('atom:entry', ns):
            title_el = entry.find('atom:title', ns)
            updated_el = entry.find('atom:updated', ns)
            id_el = entry.find('atom:id', ns)
            link_el = entry.find('atom:link', ns)
            content_el = entry.find('atom:content', ns)
            
            date_str = title_el.text if title_el is not None else ""
            updated_str = updated_el.text if updated_el is not None else ""
            entry_id = id_el.text if id_el is not None else ""
            
            link_href = ""
            if link_el is not None:
                link_href = link_el.attrib.get('href', '')
                
            content_html = content_el.text if content_el is not None else ""
            
            soup = BeautifulSoup(content_html, 'html.parser')
            
            updates = []
            current_type = None
            current_content = []
            
            # Group content elements by <h3> tags
            for child in soup.contents:
                if child.name == 'h3':
                    if current_type is not None:
                        html_content = "".join(str(c) for c in current_content).strip()
                        text_content = " ".join(c.get_text() for c in current_content if hasattr(c, 'get_text')).strip()
                        text_content = " ".join(text_content.split())
                        updates.append({
                            'type': current_type,
                            'html': html_content,
                            'text': text_content
                        })
                    current_type = child.get_text().strip()
                    current_content = []
                else:
                    if child.name is not None or str(child).strip():
                        current_content.append(child)
                        
            # Append the last update group
            if current_type is not None:
                html_content = "".join(str(c) for c in current_content).strip()
                text_content = " ".join(c.get_text() for c in current_content if hasattr(c, 'get_text')).strip()
                text_content = " ".join(text_content.split())
                updates.append({
                    'type': current_type,
                    'html': html_content,
                    'text': text_content
                })
                
            # Fallback if no <h3> tags are found in the content but it's not empty
            if not updates and content_html.strip():
                text_content = " ".join(soup.get_text().split())
                updates.append({
                    'type': 'Update',
                    'html': content_html,
                    'text': text_content
                })
                
            entries.append({
                'date': date_str,
                'updated': updated_str,
                'id': entry_id,
                'link': link_href,
                'updates': updates
            })
        return entries
    except Exception as e:
        print(f"Error parsing feed XML: {e}")
        return None

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    now = time.time()
    
    if force_refresh or not cache["data"] or (now - cache["last_fetched"] > CACHE_DURATION):
        parsed_data = fetch_feed_and_parse()
        if parsed_data is not None:
            cache["data"] = parsed_data
            cache["last_fetched"] = now
        else:
            # If fetch fails, fall back to cache if available
            if not cache["data"]:
                return jsonify({"error": "Failed to fetch release notes and no cached data available"}), 500
                
    return jsonify({
        "notes": cache["data"],
        "last_fetched": cache["last_fetched"]
    })

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5001)
