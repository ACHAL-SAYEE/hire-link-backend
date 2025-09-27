const http = require("http");
const express = require("express");
require("dotenv").config();
const PORT = process.env.PORT;
const bodyParser = require("body-parser");
const app = express();
const nodemailer = require("nodemailer");
// const fs = require("fs");
const crypto = require("crypto");
const cors = require("cors");
const server = http.createServer(app);
const initializeDB = require("./InitialiseDb/index");
// const { PDFDocument } = require("pdf-lib");
// const { createCanvas } = require("canvas");
// const poppler = require("pdf-poppler");
// const { v4: uuidv4 } = require("uuid");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const multer =require("multer");
 const { S3Client, PutObjectCommand } =require("@aws-sdk/client-s3"); 

const upload = multer({ storage: multer.memoryStorage() });

const { User, VerifyToken, PostedJobs } = require("./models/models");

const path = require("path");
const { version } = require("punycode");
// const multer = require("multer");
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: "Sattakingspinner@gmail.com",
    pass: "gpxc rjti wqbs wcis",
  },
});

app.use(cors());

app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.use(express.json({ limit: "10mb" }));
app.use(
  express.urlencoded({ limit: "10mb", extended: true, parameterLimit: 50000 })
);
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

initializeDB();
app.use((req, res, next) => {
  // req.domain = req.protocol + "://" + req.get("host");
  req.domain = "http" + "://" + req.get("host");

  next();
});
const authenticateToken = (request, response, next) => {
  let mastiToken;
  const authHeader = request.headers["authorization"];
  console.log("authHeader", authHeader);
  if (authHeader !== undefined) {
    mastiToken = authHeader.split(" ")[1];
  }
  if (mastiToken === undefined) {
    response.status(401);
    response.send("Invalid JWT Token");
  } else {
    jwt.verify(mastiToken, "MY_SECRET_TOKEN", async (error, payload) => {
      if (error) {
        response.status(401);
        response.send("Invalid JWT Token");
      } else {
        request.userId = payload.userId;
        request.email = payload.email;
        request.role = payload.role;
        next();
      }
    });
  }
};
app.post("/api/login", async (req, res) => {
  const { email, password } = req.body;
  console.log(email, password);
  try {
    let role;
    let person = await User.findOne({ email });
    console.log(person);

    if (person === null) {
      return res.status(400).send("User not found");
    }
    // const isMatched = password === person.password;

    const isMatched = await bcrypt.compare(password, person.password);
    // console.log("isMatched", isMatched);
    console.log(role);
    if (isMatched) {
      const payload = {
        email: email,
        role: person.role,
        userId: person.userId,
      };
      const token = jwt.sign(payload, "MY_SECRET_TOKEN");
      res.send({ token });
    } else {
      // res.status(401).send("incorrect password");
      return res.status(400).send("incorrect password");

      // res.redirect("/login");
    }
  } catch (e) {
    console.log(e);
    res.status(500).send(e);
  }
});

app.post("/api/register", async (req, res) => {
  const { role, email, password, name, ...rest } = req.body;
  // let exists;
  try {
    const users = await User.find({});
    // if()
    let userId;
    if (users.length == 0) userId = 202400;
    else userId = parseInt(users[users.length - 1].userId) + 1;

    const hashedPassword = await bcrypt.hash(password, 10);
    const exists = await User.findOne({ email });
    if (exists != null) return res.status(400).send("email is already taken");
    const newUser = await User.create({
      userId,
      role,
      email,
      password: hashedPassword,
      name,
    });

    let token;
    let verifyLink;
    const existingToken = await VerifyToken.findOne({ email });
    if (existingToken !== null) {
      token = existingToken.token;
    } else {
      token = crypto.randomBytes(20).toString("hex");
      await VerifyToken.create({ email, token, expires: Date.now() + 3600000 });
      setTimeout(async () => {
        await VerifyToken.deleteOne({ token });
      }, 3600000);
    }
    verifyLink = `${req.domain}/verify?token=${token}`;
    const mailOptions = {
      from: "Sattakingspinner@gmail.com",
      to: email,
      subject: "Verify your email",
      text: `Click the link to reset your password: ${verifyLink}. this link expires in 1 hour`,
    };
    transporter.sendMail(mailOptions, (error, info) => {
      if (error) {
        console.error("Error sending email:", error);
        res.status(500).send("Error sending email");
      } else {
        console.log("Email sent:", info.response);
        res.send("Email sent successfully");
      }
    });
    res.status(200).send("registered successfully");
  } catch (e) {
    res.status(500).send(`internal server error ${e}`);
  }
});

app.get("/api/status", authenticateToken, async (req, res) => {
  console.log(req.email);
  let result;
  if(req.role==="recruiter"){
   result = await User.aggregate([
  {
    $match: { email: req.email } // Find the user by email
  },
  {
    $lookup: {
      from: "postedjobs",         // collection name (check your MongoDB!)
      localField: "userId",       // field in User
      foreignField: "postedBy",   // field in PostedJobs
      as: "jobs"                  // result alias
    }
  },
  {
    $addFields: {
      jobCount: { $size: "$jobs" } // add count of jobs
    }
  },
  {
    $project: {
      password: 0, // hide sensitive fields if needed
      __v: 0
    }
  }
]);
return res.send(result[0])

  }
  else{
    result=await User.findOne({email:req.email});
    let jobs=await PostedJobs.find({});
    return res.send({...result.toJSON(),jobs}) 
  }
console.log(result)
  // if (user!=null)
  //   return res.send(user);
  //     return res.status(400).send("invalid user")
});

app.get("/verify", async (req, res) => {
  const token = req.query.token;
  const storedToken = await VerifyToken.findOne({ token });

  if (storedToken && Date.now() < storedToken.expires) {

    await VerifyToken.deleteOne({token})
    await User.updateOne({email:storedToken.email},{isVerified:true})
        res.send("verified successfully");

  } else {
    // Token is invalid or expired
    res.status(400).send("Invalid or expired token");
  }
});

app.post("/api/post-job",authenticateToken,async(req,res)=>{
  try{
   await PostedJobs.create({...req.body,postedBy:req.userId})
   res.status(201).send("posted Scuccessfully")
  }catch(e){
    console.log(e)
    res.status(500).send(`internal server error ${e}`)
  }
})

const s3 = new S3Client({
  region: "eu-north-1",
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
  }
});
console.log("s3 ",process.env.AWS_ACCESS_KEY_ID,process.env.AWS_SECRET_ACCESS_KEY)
app.post("/api/upload-resume",authenticateToken, upload.single("resume"), async (req, res) => {
  try {
    const params = {
      Bucket: "hire-link21",
      Key: `${req.userId}/resume.pdf`,
      Body: req.file.buffer,
      ContentType: "application/pdf"
    };

    await s3.send(new PutObjectCommand(params));
    await User.updateOne({email:req.email},{resumeLink:`https://hire-link21.s3.eu-north-1.amazonaws.com/${req.userId}/resume.pdf`})
    res.json({ message: "✅ File uploaded successfully!" });
  } catch (err) {
    console.error("❌ Upload error:", err);
    res.status(500).json({ error: "Upload failed" });
  }
}); 

app.put("/api/apply",authenticateToken,async (req,res)=>{
  try { 
    const {id}=req.body;
    console.log("idx ",id)
    const job=await PostedJobs.findById(id);
    if(job){
      job.appliedBy.push(req.userId);
      await job.save();
      return res.status(200).send("applied successfully")
    }
    else{
      return res.status(400).send("invalid job")
    }
  } catch (err) {
    console.error("❌ Upload error:", err);
    res.status(500).json({ error: "applied server error" });
  }
})




server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
