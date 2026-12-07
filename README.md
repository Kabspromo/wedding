# Martin and Pearl wedding guest guide

On Windows, double-click **Open Wedding Guide.cmd** to start the server and open the guest homepage. Use this launcher again after a restart or if the local link stops responding.

Open this folder in VS Code and press **F5**. Choose **Martin and Pearl · Guest guide** or **Martin and Pearl · Organiser desk**. The Windows launch task starts the local server and reuses it when it is already running. To run in a terminal on any platform with Python 3.10 or later, use `python server.py`.

The guest site opens at **http://127.0.0.1:8765/**. The organiser desk is at **/organiser**. On first launch the server creates a private key in **.local/organiser-key.txt**. Copy that key into the organiser sign-in. Guest and programme records persist in **.local/reception.sqlite3**. The static file server serves the public directory and the two vendored Three.js modules.

## Seating and invitations

Create a guest, choose a table and click a chair on its diagram. Save and copy the private invitation link. That link opens the guest’s current assignment. Changes appear on a returning guest’s next visit and refresh in an open tab. A chair can belong to one guest at a time. An organiser can also issue an invitation and assign a seat later.

The interactive hall uses the R05 table coordinates, four pillar centres and three buffet-wall openings. A5 and the L-shaped walkway share a slightly raised gold surface. S01–S04 have eight chairs each. Y01–Y10 and T01–T15 have ten each. The R05 study records tight seating clearances. The digital chair numbers describe the requested layout; confirm clearances at the venue before printing a final seating list.

Guests can use the destination controls, a numbered table map, keyboard movement and drag-to-look. A private seat route starts at E3, turns through A1 and finishes facing the assigned chair. The route is a digital preview of the proposed layout.

## Programme

The welcome page opens with a replayable Earth-to-Lubaga arrival. Reduced-motion preferences and private invitation links go straight to their destination. The day map follows the 10 a.m. Mass at Lubaga Cathedral, the drive and the reception at Nican Resort Hotel in Katale Seguku. The local map uses OpenStreetMap and OpenFreeMap data. The driving link opens current directions in Google Maps.

Guests may preview any numbered chair from the walkthrough. The initial camera faces into the table from its actual chair position, including inward-facing S-table seats. The dimensioned R05 PDF is linked under the floor plan. The M & K artwork on the hall floor and stage follows the supplied design.

The organiser can change times and locations, reorder items and publish the line-up. The guest programme starts published, with timings in East Africa Time. No guests are preloaded. Copying a link does not send an invitation.

## Hosting

This version runs on the host computer’s loopback interface. Links copied on localhost work on that computer. A guest-accessible release needs an HTTPS host, persistent writable storage and private organiser credentials. The bundled 3D library runs locally. Its MIT licence is in **vendor/LICENSE**.
