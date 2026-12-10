# Fieldnotes triangle area calculator

A small, local web app for finding the area of a triangular plot from its three
coordinate points. It uses the determinant (shoelace) formula, draws a preview
of the triangle, and saves recent calculations in a SQLite database.

## Run it

1. Install Python 3.9 or newer. There are no third-party packages to install.
2. From this folder, run:

   ```powershell
   python server.py
   ```

3. Open [http://127.0.0.1:8000](http://127.0.0.1:8000) in your browser.
4. Press Ctrl+C in the terminal to stop the server.

The database is created automatically at `data/triangles.db`. Calculations
stay on this computer. Use **Clear** in the history section to remove them.
For land measurements, use the same unit for all coordinates; the result is in
square units.

## Run tests

```powershell
python -m unittest discover -s tests -v
```
