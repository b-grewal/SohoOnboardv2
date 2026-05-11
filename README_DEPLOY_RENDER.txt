BG Housing Windrush Online App - Deploy to Render

1) Create a free GitHub repo and upload this folder.
2) Go to Render.com > New > Web Service.
3) Connect the GitHub repo.
4) Settings:
   - Runtime: Node
   - Build command: npm install
   - Start command: npm start
5) Deploy.
6) Open the Render URL on your phone/tablet.

Current output:
- Generates a ZIP containing completed Windrush DOCX files.
- PDF conversion can be added later after the DOCX generation is signed off.

Important:
- This MVP stores nothing in a database.
- Data/signatures are sent to the server only to generate the DOCX pack.
- Use HTTPS deployment only for live resident data.
