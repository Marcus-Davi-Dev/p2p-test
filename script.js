const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
const config = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
const connection = new RTCPeerConnection(config);

const encoder = new TextEncoder("utf-8");

let role;
let server;
try{
    server = new WebSocket("wss://192.168.1.105:8080"); // signaling server
} catch(err){
    console.log(err);
}

connection.onicecandidate = function (ev) {
	if (ev.candidate) {
        const r = JSON.stringify({ type: "candidate", candidate: ev.candidate });
        console.log(r);
        console.log(encoder.encode(r));
		server.send(
            r
        );
		console.log(`Ice candidate: `);
		console.log(ev.candidate);
	}
};

/**
 * @param {{
 *  type: string,
 * }} msg
 */
server.onmessage = async function (msg) {
	msg = JSON.parse(msg.data);
    console.log(msg);
	if (msg.type === "host") {
		role = "host";
        const dataChannel = connection.createDataChannel("mouse-pos");
        setChannelListeners(dataChannel);

		const offer = await connection.createOffer();
		await connection.setLocalDescription(offer);

        const r = JSON.stringify({ type: "offer", offer: offer });
        console.log(encoder.encode(r));
		server.send(
            r
        );
	} else if (msg.type === "guest") {
		role = "guest";
        connection.ondatachannel = function(ev){
            const channel = ev.channel;
            setChannelListeners(channel);
        }
	} else if (msg.type === "candidate") {
		console.log(msg.candidate);
		const iceCandidate = new RTCIceCandidate(msg.candidate);
		console.log(iceCandidate);
		await connection.addIceCandidate(iceCandidate);
	} else if(msg.type === "offer"){
        if(role !== "guest"){
            return;
        }

        await connection.setRemoteDescription(new RTCSessionDescription(msg.offer));
        const answer = await connection.createAnswer();
        connection.setLocalDescription(answer);
        const r = JSON.stringify({type: "answer", answer: answer});
        console.log(encoder.encode(r));
        server.send(
            r
        );
    } else if(msg.type === "answer"){
        if(role !== "host"){
            return;
        }

        await connection.setRemoteDescription(new RTCSessionDescription(msg.answer));
    }
};

function updatePos(pos){
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.beginPath();
    ctx.rect(pos.x-1, pos.y-1, 2, 2);
    ctx.strokeStyle = "red";
    ctx.stroke();
}

function setChannelListeners(channel){
    channel.onopen = function(){
        console.log("Channel was opened.");
    }

    channel.onclose = function(){
        console.log("Channel was closed.");
    }

    channel.onmessage = function(ev){
        const data = JSON.parse(ev.data);
        updatePos(data);
        console.log("Received data.");
    }

    canvas.addEventListener("mousemove", function(ev){
        const r = JSON.stringify({x: ev.clientX, y: ev.clientY});
        console.log(encoder.encode(r));
        channel.send(
            r
        );
        console.log("Sent message.");
    });
}