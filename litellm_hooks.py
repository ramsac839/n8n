"""LiteLLM proxy hook used by the course.

n8n's AI Agent (LangChain) sends assistant tool-call messages with `"content": []`.
SAP AI Core's orchestration service rejects that ("[] is not of type 'string'"),
so we turn empty content lists into an empty string before the request goes to SAP.
"""
from litellm.integrations.custom_logger import CustomLogger


class SapMessageFixer(CustomLogger):
    async def async_pre_call_hook(self, user_api_key_dict, cache, data, call_type):
        for message in data.get("messages") or []:
            content = message.get("content")
            if isinstance(content, list) and len(content) == 0:
                message["content"] = ""
        return data


proxy_handler_instance = SapMessageFixer()
