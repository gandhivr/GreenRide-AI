import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { StudentMaster } from './src/models/studentMaster.model.js';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/greenride_db';

// Official LJ University MSc(IT) Sem-IV Attendance Summary Records
const divA = [
  { sr: 1, name: "ANDHARIA DEVARSHI MANDAR", adm: "24004500210004" },
  { sr: 2, name: "BASITA DRASHTI AMITBHAI", adm: "24004500210012" },
  { sr: 3, name: "BHANDERI HITESHKUMAR ALPESHBHAI", adm: "24004500210016" },
  { sr: 4, name: "BHATTI VRAJRAJ MAR HIMANSHUKUMAR", adm: "24004500210019" },
  { sr: 5, name: "BHAVSAR MEET MEHULBHAI", adm: "24004500210021" },
  { sr: 6, name: "CHITTHIWALA SALMAN SALIM", adm: "24004500210040" },
  { sr: 7, name: "DALVADI JAIMIN BALDEVBHAI", adm: "24004500210047" },
  { sr: 8, name: "GOSAI JAYVIR MINESH", adm: "24004500210073" },
  { sr: 9, name: "GOSWAMI RUSHABH NILESHGIRI", adm: "24004500210074" },
  { sr: 10, name: "HEBRA VRAJKSH KRUNALKUMAR", adm: "24004500210084" },
  { sr: 11, name: "JAYSVAL NEHA HETALKUMAR", adm: "24004500210090" },
  { sr: 12, name: "JOBANPUTRA JIDNYU KAMLESHBHAI", adm: "24004500210094" },
  { sr: 13, name: "KANOJIYA DEVANSH RAJESHBHAI", adm: "24004500210104" },
  { sr: 14, name: "KAPURIYA DEVKUMAR NILESHBHAI", adm: "24004500210105" },
  { sr: 15, name: "KHOJA REHAN FIROZBHAI", adm: "24004500210109" },
  { sr: 16, name: "LAKHANA DHAVAL", adm: "24004500210115" },
  { sr: 17, name: "MAKWANA JAINIL RAMESHBHAI", adm: "24004500210124" },
  { sr: 18, name: "MANSURI MO-SAMMAD ZAID SAMIRBHAI", adm: "24004500210131" },
  { sr: 19, name: "MANSURI MO-HAMMEDKAF NAZIRAHMED", adm: "24004500210132" },
  { sr: 20, name: "MEMAKIYA DHRUVILBHAI BABUBHAI", adm: "24004500210140" },
  { sr: 21, name: "MEMON YUVRIYA YASINBHAI", adm: "24004500210141" },
  { sr: 22, name: "MIR MAHNOOR HAMIDBHAI", adm: "24004500210142" },
  { sr: 23, name: "MISTRY SUMAN SHITALBHAI", adm: "24004500210144" },
  { sr: 24, name: "MOMIN FAJILBANU MAHAMMAD IQBAL", adm: "24004500210147" },
  { sr: 25, name: "NANDOLIYA MAAJBHAI IQBALBHAI", adm: "24004500210151" },
  { sr: 26, name: "NEBHWANI RHYA KAMLESHBHAI", adm: "24004500210154" },
  { sr: 27, name: "PAGI KALPESH RANJITBHAI", adm: "24004500210157" },
  { sr: 28, name: "HARSHIT PANCHAL", adm: "24004500210158" },
  { sr: 29, name: "PARMAR YUVRAJSINH PRAVINSHINH", adm: "24004500210163" },
  { sr: 30, name: "PATEL DHRUMIL NILESHKUMAR", adm: "24004500210184" },
  { sr: 31, name: "PATEL MESHVAN KALPESHKUMAR", adm: "24004500210182" },
  { sr: 32, name: "PATEL NEEL MEHULBHAI", adm: "24004500210178" },
  { sr: 33, name: "PATEL PARTH RAMESHBHAI", adm: "24004500210174" },
  { sr: 34, name: "PATEL RUDRA CHANDRESHKUMAR", adm: "24004500210176" },
  { sr: 35, name: "PATEL SAHAL IRFAN", adm: "24004500210181" },
  { sr: 36, name: "PATEL SAI SHAILESHKUMAR", adm: "24004500210187" },
  { sr: 37, name: "PATEL TRUSHA KASHYAPBHAI", adm: "24004500210175" },
  { sr: 38, name: "PATEL YAGNIK PARESHBHAI", adm: "24004500210180" },
  { sr: 39, name: "PATEL YASHVI JAGDISHBHAI", adm: "24004500210177" },
  { sr: 40, name: "PRAJAPATI KRUPAL HARESHKUMAR", adm: "24004500210213" },
  { sr: 41, name: "SANGANI JAX ARVINDBHAI", adm: "24004500210241" },
  { sr: 42, name: "SAPOLYA JAYNESHBHAI VINODBHAI", adm: "24004500210244" },
  { sr: 43, name: "SHAH SHRUT MANANBHAI", adm: "24004500210250" },
  { sr: 44, name: "SHAH DHVAN T CHIRAL", adm: "24004500210254" },
  { sr: 45, name: "SHAH VEER JIJESHKUMAR", adm: "24004500210255" },
  { sr: 46, name: "SOLANKI DIVY PRASHANTKUMAR", adm: "24004500210268" },
  { sr: 47, name: "SONI AKSH HIVANSHUBHAI", adm: "24004500210272" },
  { sr: 48, name: "SONI AKSHAT PRASHANTBHAI", adm: "24004500210273" },
  { sr: 49, name: "THAKKAR DEV MAHESHBHAI", adm: "24004500210282" },
  { sr: 50, name: "THAKKAR PRI PANKAJKUMAR", adm: "24004500210281" },
  { sr: 51, name: "THAKKAR SHREYANSH BHARATBHAI", adm: "24004500210283" },
  { sr: 52, name: "THAKOR VINIT JIGNESHKUMAR", adm: "24004500210288" },
  { sr: 53, name: "THUMMAR MIT PRAVINBHAI", adm: "24004500210292" },
  { sr: 54, name: "TUNDIYA RAS-VASI SURESHBHAI", adm: "24004500210296" },
  { sr: 55, name: "VAGHASIYA ARPAN RAJANIKANTBHAI", adm: "24004500210300" },
];

const divB = [
  { sr: 1, name: "ASALIYA HEER MAHESHBHAI", adm: "24004500210007" },
  { sr: 2, name: "BOTADARA MEET HARESHBHAI", adm: "24004500210025" },
  { sr: 3, name: "CHAUDHARI CHIRAG PRAKASHBHAI", adm: "24004500210026" },
  { sr: 4, name: "CHAUDHARI RUTVIKKUMAR DEVJIBHAI", adm: "24004500210027" },
  { sr: 5, name: "CHAUHAN DHRUV VIKRAMBHAI", adm: "24004500210029" },
  { sr: 6, name: "DABHI DHRUVI JAYESHKUMAR", adm: "24004500210043" },
  { sr: 7, name: "DAKSH TRIVEDI", adm: "24004500210046" },
  { sr: 8, name: "DHULIYA ARYAN DINESHBHAI", adm: "24004500210053" },
  { sr: 9, name: "DIVECHA MOHD REHAN YUSUFBHAI", adm: "24004500210054" },
  { sr: 10, name: "GANDHI TIRTH VISHALKUMAR", adm: "24004500210063" },
  { sr: 11, name: "GUPTA TANISHA DIPAK", adm: "24004500210076" },
  { sr: 12, name: "KAYASTH RUDRA ASHISH", adm: "24004500210106" },
  { sr: 13, name: "KHALANI NAAZ ILYASBHAI", adm: "24004500210108" },
  { sr: 14, name: "KORAT YATIN DINESHBHAI", adm: "24004500210110" },
  { sr: 15, name: "MACWAN RIYON THOMASBHAI", adm: "24004500210120" },
  { sr: 16, name: "MAKWANA MANTHAN RAVINDRABHAI", adm: "24004500210125" },
  { sr: 17, name: "RAVAL MANTRA TUSHARKUMAR", adm: "24004500210134" },
  { sr: 18, name: "MOGHARIYA DHRIYEKKUMAR GHANSHYAMBHAI", adm: "24004500210145" },
  { sr: 19, name: "MOMIN MAHAMMAD NAUMAN ASIF HUSEN", adm: "24004500210146" },
  { sr: 20, name: "NAGAR ARCHIBEN MUKESHBHAI", adm: "24004500210149" },
  { sr: 21, name: "NIRBHAY PAWAR PRAKASH", adm: "24004500210155" },
  { sr: 22, name: "PANCHAL OM TUSHARKUMAR", adm: "24004500210159" },
  { sr: 23, name: "PARMAR TAKSHIT KISHORSINH", adm: "24004500210164" },
  { sr: 24, name: "PARMAR SURBHI KANUBHAI", adm: "24004500210168" },
  { sr: 25, name: "PARMAR SHREYANSBHAI JATINBHAI", adm: "24004500210165" },
  { sr: 26, name: "PATEL ADITYA HIREN", adm: "24004500210190" },
  { sr: 27, name: "PATEL KRUNAL KANAIYALAL", adm: "24004500210189" },
  { sr: 28, name: "PATEL MAITRI HEMANDRAKUMAR", adm: "24004500210198" },
  { sr: 29, name: "PATEL MEET ASHOKKUMAR", adm: "24004500210191" },
  { sr: 30, name: "PATEL MEET LAXMANBHAI", adm: "24004500210195" },
  { sr: 31, name: "PATEL PRINCE MUKESHBHAI", adm: "24004500210185" },
  { sr: 32, name: "PATEL PRUTHVI BRIJESHKUMAR", adm: "24004500210192" },
  { sr: 33, name: "PATEL RUDRA RAJESHKUMAR", adm: "24004500210193" },
  { sr: 34, name: "PATEL SHUBHAM ASHOKBHAI", adm: "24004500210186" },
  { sr: 35, name: "PATEL YASH BHARATBHAI", adm: "24004500210194" },
  { sr: 36, name: "PATEL BHAVESH DINESH", adm: "24004500210211" },
  { sr: 37, name: "PRISHA MODI", adm: "24004500210219" },
  { sr: 38, name: "RAJPUT ADITYA MUKESH", adm: "24004500210225" },
  { sr: 39, name: "RAMANUJ PAVAN KIRANBHAI", adm: "24004500210229" },
  { sr: 40, name: "RAOL VAISHALIBEN MAHENDRA-SINH", adm: "24004500210232" },
  { sr: 41, name: "RUDRA JAGDISHBHAI BAMANIYA", adm: "24004500210239" },
  { sr: 42, name: "SANGHARIYAT MOHAMMADSHOAYEB MOHAMMAD", adm: "24004500210243" },
  { sr: 43, name: "SHAIKH ZEYADAHMED SHAHIDBHAI", adm: "24004500210257" },
  { sr: 44, name: "SHINDE RUDRA YOGESHBHAI", adm: "24004500210263" },
  { sr: 45, name: "SISODIYA VIKRAMSINGH MANSINGH", adm: "24004500210267" },
  { sr: 46, name: "SORATHIYA HEET HARESHBHAI", adm: "24004500210274" },
  { sr: 47, name: "SURATWALA UMARFARUK RIDVANAHMED", adm: "24004500210276" },
  { sr: 48, name: "SUTHAR RITU HARESHBHAI", adm: "24004500210277" },
  { sr: 49, name: "THAKAR MANTAVYA DHARMENDRA", adm: "24004500210279" },
  { sr: 50, name: "VACHDANI VED BHAVESHBHAI", adm: "24004500210298" },
  { sr: 51, name: "VAGHASIYA HITARTH ALPESHKUMAR", adm: "24004500210302" },
  { sr: 52, name: "VAGHASIYA KAUSHAL NILESHBHAI", adm: "24004500210301" },
  { sr: 53, name: "VALA MAIMUNA KHATUN YASIN", adm: "24004500210306" },
  { sr: 54, name: "YADAV SAMMI GORAKHNATH", adm: "24004500210313" },
  { sr: 55, name: "ZALA JAIMIN RAJESHBHAI", adm: "24004500210316" },
  { sr: 56, name: "ZALAVADIYA HIT RAJNIKBHAI", adm: "24004500210318" },
];

const divC = [
  { sr: 1, name: "ASAMADI KASIMHUSSAIN ABBASALI", adm: "24004500210006" },
  { sr: 2, name: "BHAYANI GAURAV JAGDISHBHAI", adm: "24004500210022" },
  { sr: 3, name: "CHAVDA DHARMIK JAYESHBHAI", adm: "24004500210035" },
  { sr: 4, name: "CHAVDA NITIN MAHENDRABHAI", adm: "24004500210036" },
  { sr: 5, name: "CHAVDA VENCY PRAFULCHANDRA", adm: "24004500210038" },
  { sr: 6, name: "DOBARIYA DHRUVIL MANSUKHBHAI", adm: "24004500210056" },
  { sr: 7, name: "DOSHI VIRTEJ MALAYBHAI", adm: "24004500210060" },
  { sr: 8, name: "GANDHI KHANTIL DHAVALBHAI", adm: "24004500210064" },
  { sr: 9, name: "GANDHI YUG RAVINKUMAR", adm: "24004500210065" },
  { sr: 10, name: "GHANCHI MAHAMMAD IKHLAQ MAHAMMAD SIDDIK", adm: "24004500210067" },
  { sr: 11, name: "GOL BHAVIKBHAI DINESHBHAI", adm: "24004500210071" },
  { sr: 12, name: "GONDALIYA AAYUSHA PRAGNESHBHAI", adm: "24004500210072" },
  { sr: 13, name: "HARKANI ZALAK MAHESHBHAI", adm: "24004500210079" },
  { sr: 14, name: "HEMANT KUMAR MALI", adm: "24004500210081" },
  { sr: 15, name: "HIRAPARA OM BHARATKUMAR", adm: "24004500210083" },
  { sr: 16, name: "JAIN AMISHITA PAWANKUMAR", adm: "24004500210086" },
  { sr: 17, name: "JAIN MOKSHA CHOVISEN", adm: "24004500210085" },
  { sr: 18, name: "JAKASANIYA SMITKUMAR HASMUKHBHAI", adm: "24004500210088" },
  { sr: 19, name: "DHAMELIYA JEEL KAMLESHBHAI", adm: "24004500210092" },
  { sr: 20, name: "KADRI RIYAZ AHMED RAFAKAT HUSSAIN", adm: "24004500210101" },
  { sr: 21, name: "KALGATHARA UMID JAVEDBHAI", adm: "24004500210103" },
  { sr: 22, name: "KUNDARIYA KRISHABEN NILESHBHAI", adm: "24004500210112" },
  { sr: 23, name: "LUCKY JOGI", adm: "24004500210118" },
  { sr: 24, name: "MANSURI SHEZAN NAWAZAHMED", adm: "24004500210133" },
  { sr: 25, name: "MEET PANKAJKUMAR SOLANKI", adm: "24004500210138" },
  { sr: 26, name: "NANDOLIYA MIGDADAHMED SHERMOHAMMAD", adm: "24004500210152" },
  { sr: 27, name: "PARMAR MIHIRKUMAR HARESHBHAI", adm: "24004500210167" },
  { sr: 28, name: "PATEL MEETKUMAR SHAILESHBHAI", adm: "24004500210183" },
  { sr: 29, name: "PATEL HET VISHNUBHAI", adm: "24004500210196" },
  { sr: 30, name: "PATEL MIHIRKUMAR CHANDRUBHAI", adm: "24004500210197" },
  { sr: 31, name: "PATEL VANSH JAYESHKUMAR", adm: "24004500210200" },
  { sr: 32, name: "PATEL VISHNUKUMAR ROHITBHAI", adm: "24004500210199" },
  { sr: 33, name: "PATEL PREET HASMUKHBHAI", adm: "24004500210201" },
  { sr: 34, name: "PATTANI SRIJAL GIRISHBHAI", adm: "24004500210212" },
  { sr: 35, name: "PRAJAPATI UMANG LALJI", adm: "24004500210214" },
  { sr: 36, name: "RAIYANI DHARMA JITESHBHAI", adm: "24004500210223" },
  { sr: 37, name: "RAMANI KRIS RAJESHBHAI", adm: "24004500210227" },
  { sr: 38, name: "RANA DIVYANKSHINI RAJENDRASINH", adm: "24004500210230" },
  { sr: 39, name: "RATHOD HARSHRAJ LALUSINH", adm: "24004500210234" },
  { sr: 40, name: "SATAPARA PARTHKUMAR JAYESHBHAI", adm: "24004500210245" },
  { sr: 41, name: "SAU DIVYESHKUMAR BHAGVANBHAI", adm: "24004500210247" },
  { sr: 42, name: "SHAIKH MOHAMMED ANAS MOHAMMED RAFI", adm: "24004500210258" },
  { sr: 43, name: "SHUKLA SHIVAM BHARATBHAI", adm: "24004500210264" },
  { sr: 44, name: "THAKOR RANANJAYSINH ARJUNSINH", adm: "24004500210290" },
  { sr: 45, name: "VAGHELA JAYDEV ANANDSHINH", adm: "24004500210304" },
  { sr: 46, name: "VAVALIYA AVASAR SHAILESHBHAI", adm: "24004500210308" },
  { sr: 47, name: "VEKARIYA BHAVYA KETANKUMAR", adm: "24004500210310" },
  { sr: 48, name: "VIRWANI RAJESHBHA", adm: "24004500210311" },
  { sr: 49, name: "VOHRA MO ABRAAN AIYYUBBHAI", adm: "24004500210312" },
  { sr: 50, name: "KADAKIYA JANVI RAJESHBHAI", adm: "24004500210100" },
  { sr: 51, name: "RAM DHRUVKUMAR ARVINDBHAI", adm: "24004500210226" },
  { sr: 52, name: "HALAI MOH AAMIL MOH.AARIFBHAI", adm: "2500450213001" },
];

const divD = [
  { sr: 1, name: "ANDANI MANAN KALPESHBHAI", adm: "24004500210003" },
  { sr: 2, name: "BAROT DEVANSH KISHAN", adm: "24004500210010" },
  { sr: 3, name: "BAROT DEVANY MANISHBHAI", adm: "24004500210011" },
  { sr: 4, name: "BHATTI HUZEFA HAMIDKHAN", adm: "24004500210020" },
  { sr: 5, name: "CHAUHAN BHUMIBEN DASHARATHSINH", adm: "24004500210034" },
  { sr: 6, name: "CHOPADA DEVAL JITESHBHAI", adm: "24004500210041" },
  { sr: 7, name: "DABHI DHARMESH SANJAYBHAI", adm: "24004500210044" },
  { sr: 8, name: "DOBARIYA HET BIPINBHAI", adm: "24004500210057" },
  { sr: 9, name: "GHANVA KRUNAL JAYESHBHAI", adm: "24004500210068" },
  { sr: 10, name: "GHANSKATA KEYUR NANDLALBHAI", adm: "24004500210069" },
  { sr: 11, name: "ZALAVADIYA DHARMIK MUKESHBHAI", adm: "24004500210317" },
  { sr: 12, name: "HIRPARA RONAK ALKESHBHAI", adm: "24004500210084" },
  { sr: 13, name: "JOSHI DEVANSH NAYANKUMAR", adm: "24004500210096" },
  { sr: 14, name: "KACHWALA PRATHAM RAGHAVENDRA", adm: "24004500210099" },
  { sr: 15, name: "KAHAR HARSH NARENDRABHAI", adm: "24004500210102" },
  { sr: 16, name: "KUNPARA JAY PANKAJBHAI", adm: "24004500210113" },
  { sr: 17, name: "KUSHWAH ANKESH PURUSHOTTAM", adm: "24004500210114" },
  { sr: 18, name: "LIMBACHIYA ANJULIBEN AMRATBHAI", adm: "24004500210116" },
  { sr: 19, name: "MAKWANA RIDDHI BABUBHAI", adm: "24004500210126" },
  { sr: 20, name: "MALEK TANVIR ZAKIRHUSAIN", adm: "24004500210127" },
  { sr: 21, name: "MARU VANSH HARESHBHAI", adm: "24004500210135" },
  { sr: 22, name: "MATHAKIYA FAIZAN ILMUDIN", adm: "24004500210136" },
  { sr: 23, name: "MIRZA SAMAYIM IMAMUDDIN", adm: "24004500210143" },
  { sr: 24, name: "MUDALIYAR ADITYA SATISH", adm: "24004500210148" },
  { sr: 25, name: "NAKARANI YASHVI RAMESHBHAI", adm: "24004500210150" },
  { sr: 26, name: "PANCHAL HANSINI MAYUR", adm: "24004500210160" },
  { sr: 27, name: "PANCHASARA MALAY KISHORBHAI", adm: "24004500210161" },
  { sr: 28, name: "PATEL JAY KAMLESHBHAI", adm: "24004500210202" },
  { sr: 29, name: "PATEL MONIL KETANKUMAR", adm: "24004500210209" },
  { sr: 30, name: "PRAJAPATI SUHAN KHETAMBHAI", adm: "24004500210215" },
  { sr: 31, name: "PUJARA PRINCE NARESHKUMAR", adm: "24004500210220" },
  { sr: 32, name: "RABARI MANAV BALDEVBHAI", adm: "24004500210221" },
  { sr: 33, name: "SANGHANI DARSHIT GHANSHYAMBHAI", adm: "24004500210242" },
  { sr: 34, name: "SEN YOGESH GOPALBHAI", adm: "24004500210248" },
  { sr: 35, name: "SHAIKH MOHAMMED ZAKI MOHAMMED RIZWAN", adm: "24004500210260" },
  { sr: 36, name: "SHAIKH MOHAMMED ALTAMAS MOHAMMEDALI", adm: "24004500210259" },
  { sr: 37, name: "SHERADIYA ANSH ALPESHBHAI", adm: "24004500210262" },
  { sr: 38, name: "SHYANI TANYI KRITIBHAI", adm: "24004500210265" },
  { sr: 39, name: "SOLANKI KRISHNA ARVINDBHAI", adm: "24004500210269" },
  { sr: 40, name: "SOLANKI DHRUVI JIGNESHKUMAR", adm: "24004500210271" },
  { sr: 41, name: "SOLANKI TIRTH AMIT BHAI", adm: "24004500210270" },
  { sr: 42, name: "SUTHAR NIKUNKUMAR RAMESHCHANDRA", adm: "24004500210278" },
  { sr: 43, name: "THAKAR MAHI PRANAVBHAI", adm: "24004500210280" },
  { sr: 44, name: "THAKKAR HETANSH BIPINBHAI", adm: "24004500210284" },
  { sr: 45, name: "THAKKAR MEET ASHWINKUMAR", adm: "24004500210285" },
  { sr: 46, name: "TOGADIYA ANSH PRAFULBHAI", adm: "24004500210293" },
  { sr: 47, name: "UBHADIYA BHARGAV MUKESHBHAI", adm: "24004500210297" },
  { sr: 48, name: "VALLUVAR TANISH MANIKANDAN", adm: "24004500210307" },
  { sr: 49, name: "YADAV ABHISHEK ANIL", adm: "24004500210314" },
  { sr: 50, name: "CHATBAR TUSHAR VIPULKUMAR", adm: "24004500210039" },
  { sr: 51, name: "SHAH JAINAM BHAVINBHAI", adm: "24004500210256" },
  { sr: 52, name: "PRAJAPATI HANI RAHULBHAI", adm: "24004500210218" },
  { sr: 53, name: "JADAVANEE NANDANEE ARUNBHAI", adm: "2300450210091" },
];

const divE = [
  { sr: 1, name: "AMBALIYASANA JAFARALI ZAKIRALI", adm: "24004500210002" },
  { sr: 2, name: "BAMBHIYA VIPUL BABUBHAI", adm: "24004500210009" },
  { sr: 3, name: "BAVAN MAHAMMAD FAHIM JUNEDBHAI", adm: "24004500210013" },
  { sr: 4, name: "BHADJA RAJAN SHANTILAL", adm: "24004500210015" },
  { sr: 5, name: "BHARVAD YOG RAKESHBHAI", adm: "24004500210017" },
  { sr: 6, name: "BHARWAD JAYESH GOVINDBHAI", adm: "24004500210018" },
  { sr: 7, name: "BODA TILAK MANHARBHAI", adm: "24004500210023" },
  { sr: 8, name: "BOGHARA HETKUMAR HARSHADBHAI", adm: "24004500210024" },
  { sr: 9, name: "CHAUHAN ABHAYSING KRISHNAPALSING", adm: "24004500210031" },
  { sr: 10, name: "DABHI SAHILKUMAR PRAVINKUMAR", adm: "24004500210045" },
  { sr: 11, name: "DAMOR DEVISHA KILRAJ", adm: "24004500210048" },
  { sr: 12, name: "DAVE NAMRATABEN KIRANBHAI", adm: "24004500210050" },
  { sr: 13, name: "DESAI MISHRI SNEHAL", adm: "24004500210051" },
  { sr: 14, name: "DUBALIYA AVEJ USMANBHAI", adm: "24004500210061" },
  { sr: 15, name: "GANATRA MAITRI SUKETU", adm: "24004500210062" },
  { sr: 16, name: "GANDHI VRAJ UMESHKUMAR", adm: "24004500210066" },
  { sr: 17, name: "GOYANI DEEP MANISHBHAI", adm: "24004500210075" },
  { sr: 18, name: "HALANI AARYAN JAHIRUDIN", adm: "24004500210078" },
  { sr: 19, name: "JAIN HARSHIT DILIPBHAI", adm: "24004500210087" },
  { sr: 20, name: "JALAPURIYA YASH NAYANKUMAR", adm: "24004500210089" },
  { sr: 21, name: "JIVANI MONIKA JITUBHAI", adm: "24004500210093" },
  { sr: 22, name: "JOGI MANTHAN TUSHARBHAI", adm: "24004500210095" },
  { sr: 23, name: "JOSHI DHRUV PRAKASHBHAI", adm: "24004500210097" },
  { sr: 24, name: "KAZI MOHAMMADMANAN HABIBAIYA", adm: "24004500210107" },
  { sr: 25, name: "KUMBHANI NIHAR HARSUKHBHKAI", adm: "24004500210111" },
  { sr: 26, name: "UMBACHIYA SMEET ASHVINBHAI", adm: "24004500210117" },
  { sr: 27, name: "LUKHI MAN SHAILESHBHAI", adm: "24004500210119" },
  { sr: 28, name: "MALIK SAAD HUSSAIN SAMIR HUSSAIN", adm: "24004500210128" },
  { sr: 29, name: "MANANGORIYA JAY HIMMATBHAI", adm: "24004500210130" },
  { sr: 30, name: "NAREJA SUHAN SALIMBHAI", adm: "24004500210153" },
  { sr: 31, name: "PARMAR JAYRAJ HARIBHAI", adm: "24004500210166" },
  { sr: 32, name: "PARMAR NARESHBHAI KANUBHAI", adm: "24004500210170" },
  { sr: 33, name: "PATADIYA ARPITA CHANDULAL", adm: "24004500210173" },
  { sr: 34, name: "PATEL JANVI RAJENDRA", adm: "24004500210208" },
  { sr: 35, name: "PATEL NIHARIKA HARSHADBHAI", adm: "24004500210205" },
  { sr: 36, name: "PATEL OM KRUSHNAKANTBHAI", adm: "24004500210204" },
  { sr: 37, name: "PRAJAPATI RUDRA SURESH BHAI", adm: "24004500210217" },
  { sr: 38, name: "PRAJAPATI TIRTH RAJENDRAGUMAR", adm: "24004500210216" },
  { sr: 39, name: "RADHANPURI MAHIBANNUMOHAMMADMUSTAKBH", adm: "24004500210222" },
  { sr: 40, name: "RANA JAYVEERSINH PRAVINSINH", adm: "24004500210231" },
  { sr: 41, name: "RATHOD MILAP DINESHBHAI", adm: "24004500210236" },
  { sr: 42, name: "RAVAL RUCHITKUMAR KRUNALBHAI", adm: "24004500210238" },
  { sr: 43, name: "SATHWARA PRINCE AMITKUMAR", adm: "24004500210246" },
  { sr: 44, name: "SHAH HARSH NALESH", adm: "24004500210249" },
  { sr: 45, name: "PARSHWA AVINASHBHAI SHAH", adm: "24004500210252" },
  { sr: 46, name: "SHARMA KAVY ANIL", adm: "24004500210261" },
  { sr: 47, name: "SINHA HARMEET KAMALKUMAR", adm: "24004500210266" },
  { sr: 48, name: "TRIVEDI NANDISH ANANTBHAI", adm: "24004500210294" },
  { sr: 49, name: "VAHORA ALFAJBAI AIYUBBHAI", adm: "24004500210305" },
  { sr: 50, name: "YADAV RISHIRAJ RAMESH", adm: "24004500210315" },
  { sr: 51, name: "KALAL DAKSH SURESH", adm: "2500450210081" },
];

async function populateAllStudents() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB for Complete 267 LJ University Student Ingestion...');

    const allDivisions = [
      ...divA.map((s) => ({ ...s, div: 'DIV-A' })),
      ...divB.map((s) => ({ ...s, div: 'DIV-B' })),
      ...divC.map((s) => ({ ...s, div: 'DIV-C' })),
      ...divD.map((s) => ({ ...s, div: 'DIV-D' })),
      ...divE.map((s) => ({ ...s, div: 'DIV-E' })),
    ];

    let inserted = 0;
    let updated = 0;

    for (const item of allDivisions) {
      const formattedName = item.name
        .split(/\s+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');

      const existing = await StudentMaster.findOne({ enrollmentNumber: item.adm });

      if (existing) {
        existing.studentName = formattedName;
        existing.universityName = 'LJ University';
        existing.sourceFile = `SEM-4-FINAL ATTENDNACE SUMMERY-TILL-22.04.2026.pdf (${item.div})`;
        await existing.save();
        updated++;
      } else {
        await StudentMaster.create({
          enrollmentNumber: item.adm,
          studentName: formattedName,
          universityName: 'LJ University',
          mobileNumber: 'N/A',
          sourceFile: `SEM-4-FINAL ATTENDNACE SUMMERY-TILL-22.04.2026.pdf (${item.div})`,
        });
        inserted++;
      }
    }

    console.log(`\n🎉 267 OFFICIAL LJ UNIVERSITY STUDENTS POPULATED SUCCESSFULLY!`);
    console.log(`Inserted: ${inserted}, Updated: ${updated}`);

    const totalCount = await StudentMaster.countDocuments({});
    console.log(`Total Master Student Records in Database now: ${totalCount}`);

    process.exit(0);
  } catch (error) {
    console.error('Error populating all students:', error);
    process.exit(1);
  }
}

populateAllStudents();
