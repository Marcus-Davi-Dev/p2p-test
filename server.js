const {WebSocketServer, WebSocket} = require("ws");
const fs = require("fs");
const http = require("https");

const certOptions = {
    cert: fs.readFileSync("./../../../cert/server/cert.crt", "utf-8"),
    key: fs.readFileSync("./../../../cert/server/cert.key", "utf-8")
};

const server = http.createServer(certOptions, (req, res)=>{
    res.writeHead(200, {"Content-Type": "text/plain"});
    res.end("Succesfully connected to the server");
});

const wss = new WebSocketServer({server});
console.log("Servidor funcionando na porta 8080.");

/**
 * @type {Set<WebSocket>}
*/
const clients = new Set();
const clientsPair = []
const decoder = new TextDecoder();

function fillEmptyBits(str, size = 8){
    return "0".repeat(Math.max(size - str.length, 0)) + str;
}

let messageCount = 0;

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
        clients.forEach(function (client){
            if(client !== socket && client.readyState === WebSocket.OPEN){
                client.send(decoder.decode(message)); // test purposes
            }
        });
    });

    socket.on("close", function(){
        console.log("Client disconnected.");
    });
});

function getPayload(data){
    // second byte, transformed into bits
    const byte2 = data[1].toString(2);
    // and then the 9-15 (index) bits are read
    const length = parseInt(byte2.split("").slice(1).join(""), 2); // unsigned integer
    const isMasked = byte2[0] === "1";
    let maskIndex = 2;

    let payload;
    
    if(length <= 125){
        payload = data.slice(2 + isMasked ? 4 : 0);
    } else if(length === 126){
        let length2 = data.slice(2, 4); // next 16 bits
        length2 = (length2[0] << length2[1].toString(2).length) + length2[1];
        payload = data.slice(4, length2 + isMasked ? 4 : 0);
    } else {
        const bytes = data.slice(2, 10); // next 64 bits (8 bytes)
        let length = 0;
        for(let i = 0; i < bytes.length; i++){
            length = length << 8 + bytes[i];
        }
        payload = data.slice(10, length + isMasked ? 4 : 0);
    }

    if(isMasked) payload.map((byte, i)=>{byte ^ message[maskIndex + (i % 4)]});
    return decoder.decode(payload);
}

function logData(data){
    let text = `MENSAGEM ${++messageCount}:\n`;
    for(let i = 0; i < data.length; i++){
        if(i === 0){
            text += `${fillEmptyBits(data[i].toString(2))}`;
            continue;
        }
        text += ` ${fillEmptyBits(data[i].toString(2))}`;
    }
    fs.appendFileSync("./logs.txt", text+"\n");
}

server.listen(8080, function(){
    console.log("HTTP running on port 8080.");
});