# Debugging insights

Read these to develop insight into why the code doesn't function as intended - which is like a failure to detect and adapt intended changes to the DOM code or html script or json chunks - however you see the data on the Facebook.com/reels/<reelid> pages

The first reel presents as a json/application chunk which we scan, finding data about the creator and possibly other metadata. Many features work on the first reel but don't work elsewhere because of this next point.
The secondary and following reels appear as lazy loading json/application chunks of information that need to be targeted differently. We have been working on this in the meta text deep scan code but there are many other parts of the code such as blocking, placeholder code injection, media killing which don't function on these reels or seem to be able to detect and work with these other types of json/application

Solution idea: Whatever locates and identifies these json/application chunks needs to always look for the 2 kinds of data length and types so there is a uniform approach to all the reels that are being loaded then responded to by this network content filter script that we are developing.