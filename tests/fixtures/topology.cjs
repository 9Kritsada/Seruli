const site={id:'prem',name:'PREM',groups:[{id:'gym',name:'Gym building'}],hosts:[{id:'core',name:'CORE-SW1',address:'10.0.0.1',port:22},{id:'fiber',name:'CORE-SW2-FIBER',address:'10.0.0.14',port:22},{id:'gym',name:'Gym-SW1',address:'10.0.0.16',port:22,groupId:'gym'},{id:'admin',name:'Admin-SW1',address:'10.0.0.21',port:22}]};
const lldp=`Local Intf: Te1/0/5
Chassis id: 0011.2233.4414
Port id: TenGigabitEthernet1/0/24
Port Description: Core uplink
System Name: CORE-SW2-FIBER
System Description: Lab switch
Management Addresses:
  IP address: 10.0.0.14
Total entries displayed: 1`;
const cdp=`Device ID: CORE-SW2-FIBER
Entry address(es):
  IP address: 10.0.0.14
Platform: Cisco lab, Capabilities: Switch
Interface: TenGigabitEthernet1/0/5, Port ID (outgoing port): Te1/0/24
Holdtime : 120 sec
Total cdp entries displayed: 1`;
const reverse=`Local Interface: Te1/0/24
Chassis id: 0011.2233.4401
Port id: TenGigabitEthernet1/0/5
System Name: CORE-SW1
Management Addresses:
  IPv4 address: 10.0.0.1
-----------------------
Local Interface: Te1/0/1
Chassis id: 0011.2233.4416
Port id: Te4
System Name: Gym-SW1
Management Addresses:
  IPv4 address: 10.0.0.16
Total entries displayed: 2`;
module.exports={site,lldp,cdp,reverse};
