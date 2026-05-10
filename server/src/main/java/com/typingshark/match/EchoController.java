package com.typingshark.match;

import com.typingshark.match.dto.EchoMessage;
import com.typingshark.match.dto.EchoResponse;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.SendTo;
import org.springframework.stereotype.Controller;

@Controller
public class EchoController {

    @MessageMapping("/echo")
    @SendTo("/topic/echo")
    public EchoResponse echo(EchoMessage msg) {
        return new EchoResponse(msg.text(), System.currentTimeMillis());
    }
}
