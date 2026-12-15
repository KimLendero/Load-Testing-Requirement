import xml.etree.ElementTree as ET
p = r"wordpress/import/tacloban-content.xml"
tree = ET.parse(p)
root = tree.getroot()
ns = {"wp":"http://wordpress.org/export/1.2/","content":"http://purl.org/rss/1.0/modules/content/"}
items = root.findall("./channel/item")
print("XML OK, items:", len(items))
types = {}
for i in items:
    t = i.findtext("wp:post_type", namespaces=ns)
    types[t] = types.get(t,0)+1
print(types)
print("sample title:", (items[0].findtext("title") or "").encode("ascii","backslashreplace").decode())
print("content chars:", len(items[0].findtext("content:encoded", namespaces=ns) or ""))

