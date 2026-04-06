## findReelMetaContext source logging insights

# Following
Note that we got from Source 3 this - so we can use this to (1) aquire the Creator Name if needed, and store an attribute that we are Following=true for that creator. Rather than store it we might put a note in the HUD under CURR: line that says "Following" we would parse these - the "Following" and the "Amanda's Mild Takes" creator name from such a resulting aria-label:
Sometimes it just says Following but not the creator name - that's fine if we already got the creator name.
example: [S3] aria-label: Following Amanda's Mild Takes

# Liked
Detects actions - clicking like creates detection but ... how do we pick up if it's liked already because that's an indication we've seen it already and can skip it without blocking that Creator
[S3] aria-label: Remove Like
[S3] aria-label: Change Like reaction 

# These kinds of results can be discarded so they don't appear in the Meta Text area
These only seemed to be recovered on first reel indicating we aren't feeding subsequent chunks in OR its not in subsequent chunks
[S3] aria-label: Shared with Public
[S3] aria-label: Previous items
[S3] aria-label: Next items
[S3] aria-label: Change Position
[S3] aria-label: Menu
Indicates that the volume slider was used  
[S3] aria-label: Change volume  

# React 
What does this mean - deeper research on AI to ask
I observed that React can be the signal that there was a like on this reel already
[S3] aria-label: React

# Telemetry numbers with K and . can be ignored
[S9] nearby_text: 22.3K7132.8K

# Stuff from source 5
[S5] title: Verified account
[S5] img: Shared with Public

# VP id vpuid ...
What is this one about - i'll look into it. This was an updated algorithm so that's why it has 6+ 
Video Player Unique ID -- likely a random hash or random generated number used for tracking purposes by Facebook Reels.
Can be used to detect when a reel changes - has that potential.
[S6+] data-any: i-vpuid-ff2d92b35f0740ae3d