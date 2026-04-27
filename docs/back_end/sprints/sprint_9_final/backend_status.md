# Sprint 9 Backend Status

## Overview
This document discuess the recent changes and current states of the backend development, as of 4/20/2026.

## Current Branches
Important git branches for the backend development are:
- `SmoothWebRTC-sprint8` - This branch is not updated with the latest code, but is an example of using WebRTC for live camera streaming.
- `feature/sprint-8-jobsite-streaming` -  This branch is the most up to date for camera streaming. It uses HLS for the streaming protocol.


## Media Relay Service
The media relay service is a scalable microservice in railway that handles getting the video stream from the camera and relaying it to the frontend. It uses MediaMTX for the media relay operations. One of the benifits to using MediaMTX is that is can handle multiple streams, and doesn't start a session until it get a request. This reduces data costs and server load.
There are other options for a media server, as long as it can handle RTSP streams and RTMP as inputs and output HLS or WebRTC streams for browser consumption. We've had some trouble with MediaMTX playing nice with railway. Railway makes it difficult to attach a .yml file for configuration. Technically, the Media Server doesn't need to be run in railway, but keeping it interal would probably be best for low latency.

In this folder I've attached a .yml config file as an example of how to run multiple camera streams through MediaMTX. When I've run this locally in Docker, it works great, I can pull multiple streams and view them in my browser. `http://localhost:8889/TestCam1` The issue is getting it to run in railway. This really hasn't been an issue when the cameras are hardcoded, but to add and remove cameras dynamically is proving to be difficult.

One potential solution is to use the MediaMTX API to dynamically add and remove camera streams. In this folder I've attached a mediamtx_rtsp.py which can act as a simple codebase for calling the MediaMTX API.
Another potential solution is to use a different media server that is easier to deploy in railway. 

#### MediaMTX Documentation
- https://mediamtx.org/docs/kickoff/introduction
- https://github.com/bluenviron/mediamtx


## Future Work and Recommendations
Creating a route or function in the main web app that adds and removes cameras dynamically from the Media Server Configuration files at the time the camera is added or removed from the database. You'd need to ensure that the camera configurations are loaded properly when the Media Server is restarted.

Another note that should be fairly easy is to update the CRUD operations for the companies and sites table to reflect the most recent update to the database schema.
