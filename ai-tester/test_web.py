import asyncio
from langchain_openai import ChatOpenAI
from browser_use import Agent

# FIX: Membuat class turunan untuk menyuntikkan atribut 'provider'
# agar tidak terjadi AttributeError dari dalam library browser-use.
class CustomChatOpenAI(ChatOpenAI):
    @property
    def provider(self):
        return "openai"

async def main():
    # Gunakan CustomChatOpenAI alih-alih ChatOpenAI biasa
    llm = CustomChatOpenAI(
        model="ling-3.0-flash", 
        base_url="http://localhost:1337/v1", 
        api_key="sk-local", 
        temperature=0.0
    )

    task_instruction = """
    1. Buka http://localhost:3000
    2. Cek apakah ada elemen input teks, lalu ketik 'Test dari AI'
    3. Beritahu saya apa saja teks yang muncul di halaman utama tersebut.
    """

    agent = Agent(
        task=task_instruction,
        llm=llm
    )
    
    await agent.run()

if __name__ == "__main__":
    asyncio.run(main())