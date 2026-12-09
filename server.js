const {WebSocketServer, WebSocket} = require("ws");
const fs = require("fs");
const http = require("https");

const certOptions = {
    cert: fs.readFileSync("./../../../cert/server/cert.crt", "utf-8"),
    key: fs.readFileSync("./../../../cert/server/cert.key", "utf-8")
};

const server = http.createServer(certOptions, (req, res)=>{
    res.writeHead(200, {"Content-Type": "text/plain"});
    res.end("Succesfully connectde to the server");
});

const wss = new WebSocketServer({server});
console.log("Servidor funcionando na porta 8080.");

/**
 * @type {Set<WebSocket>}
 */
const clients = new Set();
const clientsPair = []

function fillEmptyBits(str, size = 8){
    return "0".repeat(Math.max(size - str.length, 0)) + str;
}

wss.on("connection", function(socket){
    clients.add(socket);
    clientsPair.push(socket);
    // console.log("Socket:");
    // console.log(socket);
    if(clientsPair.length === 2){
        clientsPair[0].send(JSON.stringify({type: "host"}));
        clientsPair[1].send(JSON.stringify({type: "guest"}));
        clientsPair.pop();
        clientsPair.pop();
    }

    socket.on("message", function(message){
        // second byte, transformed into bits
        const byte2 = message[1].toString(2);
        // and then the 9-15 (index) bits are read
        const length = parseInt(byte2.split("").slice(1).join(""), 2); // unsigned integer
        const isMasked = byte2[0] === "1";
        let maskIndex = 2;
        
        if(length <= 125){
            payload = message.slice(2 + isMasked ? 4 : 0);
        } else if(length === 126){
            let length2 = message.slice(2, 4); // next 16 bits
            length2 = (length2[0] << length2[1].toString(2).length) + length2[1];
            payload = message.slice(4, length2 + isMasked ? 4 : 0);
        } else {
            const bytes = message.slice(2, 10); // next 64 bits (8 bytes)
            let length = 0;
            for(let i = 0; i < bytes.length; i++){
                length = length << 8 + bytes[i];
            }
            payload = message.slice(10, length + isMasked ? 4 : 0);
        }
        console.log("MESSAGE: ");
        for(let i = 0; i < message.length; i++){
            if(i === 0){
                console.log(`${fillEmptyBits(message[i].toString(2))}`);
                continue;
            }
            console.log(`${fillEmptyBits(message[i].toString(2))}`);
        }

        if(isMasked) payload.map((byte, i)=>{byte ^ message[maskIndex + (i % 4)]});
        const decoder = new TextDecoder();
        const content = decoder.decode(payload);

        clients.forEach(function (client){
            if(client !== socket && client.readyState === WebSocket.OPEN){
                client.send(content); // content already is a string
            }
        });
    });

    socket.on("close", function(){
        console.log("Client disconnected.");
    });
});

server.listen(8080, function(){
    console.log("HTTP running on port 8080.");
});