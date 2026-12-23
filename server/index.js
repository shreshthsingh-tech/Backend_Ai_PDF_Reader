const express = require('express');
const multer = require('multer');
const { PDFParse } = require('pdf-parse');
const fs = require('fs');
const {GoogleGenAI} = require('@google/genai');
require('dotenv').config();


const app =express();  

const upload = multer({dest: "uploads/"});

const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
})

async function createEmbedding(text) {
   const response = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: text,
    }); 

    return response.embeddings[0].values;
};

function cosineSimilarity(vecA,vecB){
    let dotProduct = 0;
    for(let i=0; i<vecA.length; i++){
        dotProduct += vecA[i] * vecB[i];
    }
    return dotProduct;
}

app.get('/',(req,res)=>{
    res.send('hey i am shreshth');
})

app.post('/upload', upload.single('pdf'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).send('Please upload a PDF');
        }

        console.log(req.body);

        const dataBuffer = await fs.promises.readFile(req.file.path);

        const parser = new PDFParse({
            data: new Uint8Array(dataBuffer)
        });

        const pdfData = await parser.getText();

        const text =pdfData.text;

        const chunks = text.split("\n\n").filter((chunk)=>chunk.trim()!='');

        const chunkEmbeddings = [];
        for(const chunk of chunks){
            const embedding = await createEmbedding(chunk);

            chunkEmbeddings.push({
                text: chunk,
                embedding
            });
        }

        const question = req.body.question;
        const questionEmbedding = await createEmbedding(question);

        // const matchedChunk = chunks.find((chunk)=> chunk.toLowerCase().includes('http'));
        let bestChunk = null;
        let bestScore = -Infinity;

        for(const items of chunkEmbeddings){
            const score = cosineSimilarity(questionEmbedding,items.embedding);
            if(score>bestScore){
                bestChunk = items.text;
                bestScore = score;
            }
        }
        console.log(bestChunk);
        console.log(bestScore);
        const response = await ai.models.generateContent({
        model: "gemini-3.8-flash",
        contents: `Answer the question using the context: ${bestChunk} and Questions is: ${question}`
        });
        res.send(response.text);
        

        await parser.destroy();

    } catch (error) {
        console.error('PDF Error:', error);
        res.status(500).send('Unable to extract PDF text');

    } finally {
        if (req.file) {
            await fs.promises.unlink(req.file.path).catch(() => {});
        }
    }
});

app.listen(3000,()=>{
    console.log('server is running on port 3000');
})